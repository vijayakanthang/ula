-- Staging only. No live reads, backfills, Storage bucket changes or Realtime activation.
-- Fail on name collision rather than modifying a pre-existing schema.
begin;
create schema ula;
revoke all on schema ula from public, anon, authenticated;
grant usage on schema ula to authenticated, service_role;

-- Preserve Ula IDs independently of the optional, server-verified Supabase identity.
create table ula.profiles (
  id uuid primary key,
  auth_id uuid unique references auth.users(id) on delete set null,
  display_name text not null,
  handle text unique check (handle ~ '^[a-z][a-z0-9_]{2,23}$'),
  bio text,
  published boolean not null default false,
  check (not published or handle is not null)
);
create table ula.trips (
  id uuid primary key,
  name text not null,
  destination text not null,
  start_date date,
  end_date date,
  stage text not null,
  revision bigint not null check (revision >= 0),
  check ((start_date is null) = (end_date is null) and (start_date is null or start_date <= end_date))
);
create table ula.memberships (
  trip_id uuid references ula.trips,
  member_id text,
  profile_id uuid references ula.profiles,
  display_name text not null,
  role text not null check (role in ('Leader','Co-leader','Member','Guest')),
  name_consent boolean not null default false,
  departed_at timestamptz,
  primary key (trip_id, member_id)
);
create unique index active_memberships on ula.memberships(profile_id,trip_id) where departed_at is null;
create table ula.invites (
  token_digest text primary key,
  trip_id uuid not null references ula.trips,
  claim_member text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  foreign key (trip_id,claim_member) references ula.memberships
);
create index trip_invitations on ula.invites(trip_id);
create table ula.join_requests (
  id text primary key,
  trip_id uuid not null references ula.trips,
  applicant uuid not null references ula.profiles,
  intro text not null,
  status text not null check (status in ('pending','accepted','declined','withdrawn')),
  created_at timestamptz not null default now()
);
create unique index pending_request on ula.join_requests(trip_id,applicant) where status='pending';
create index user_requests on ula.join_requests(applicant,status);
create table ula.itinerary_items (
  trip_id uuid references ula.trips,
  id text,
  day_number integer not null check(day_number > 0),
  position integer not null,
  detail jsonb not null,
  primary key(trip_id,id)
);
create index trip_schedule on ula.itinerary_items(trip_id,day_number,position);
create table ula.expenses (
  trip_id uuid references ula.trips,
  id text,
  author text not null,
  amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  personal boolean not null default false,
  title text not null,
  allocation jsonb not null,
  receipt_key text,
  primary key(trip_id,id),
  foreign key(trip_id,author) references ula.memberships
);
create table ula.payments (
  trip_id uuid references ula.trips,
  id text,
  payer text not null,
  payee text not null,
  amount_paise bigint not null check(amount_paise between 1 and 9007199254740991),
  confirmed boolean not null default false,
  primary key(trip_id,id),
  check (payer <> payee),
  foreign key(trip_id,payer) references ula.memberships,
  foreign key(trip_id,payee) references ula.memberships
);
create table ula.messages (
  trip_id uuid references ula.trips,
  id text,
  author text not null,
  body jsonb not null,
  created_at timestamptz not null default now(),
  primary key(trip_id,id),
  foreign key(trip_id,author) references ula.memberships
);
create index latest_messages on ula.messages(trip_id,created_at desc,id);
create table ula.photos (
  trip_id uuid references ula.trips,
  id text,
  author text not null,
  object_key text not null unique,
  thumb_key text,
  card_key text,
  caption text,
  consent boolean not null default false,
  primary key(trip_id,id),
  foreign key(trip_id,author) references ula.memberships
);
-- Server-only projection. Recheck visibility, blocks and consent at read time.
create table ula.publications (
  trip_id uuid references ula.trips,
  kind text check(kind in ('open','public')),
  destination text not null,
  snapshot jsonb not null,
  listed boolean not null default false,
  published_at timestamptz not null,
  primary key(trip_id,kind)
);
create index recent_listings on ula.publications(kind,published_at desc,trip_id) where listed;
create index destination_listings on ula.publications(lower(destination),kind,published_at desc,trip_id) where listed;
create table ula.ideas (
  id uuid primary key,
  author uuid not null references ula.profiles,
  place text not null,
  body text not null,
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
create index recent_ideas on ula.ideas(created_at desc,id) where not hidden;
create table ula.comments (
  id uuid primary key,
  author uuid not null references ula.profiles,
  idea_id uuid references ula.ideas,
  trip_id uuid references ula.trips,
  body text not null,
  created_at timestamptz not null default now(),
  check ((idea_id is null) <> (trip_id is null))
);
create index idea_replies on ula.comments(idea_id,created_at);
create index trip_questions on ula.comments(trip_id,created_at);
create table ula.follows (
  follower uuid references ula.profiles,
  target uuid references ula.profiles,
  primary key(follower,target),
  check (follower <> target)
);
create table ula.saves (
  profile_id uuid references ula.profiles,
  trip_id uuid,
  kind text,
  primary key(profile_id,trip_id,kind),
  foreign key(trip_id,kind) references ula.publications
);
create table ula.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references ula.profiles,
  kind text not null,
  thread_id uuid not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index inbox on ula.notifications(profile_id,created_at desc,id);

-- Deny default API access. Only a trusted backend validates and writes domain actions.
do $$
declare relation_name text;
begin
  for relation_name in select tablename from pg_tables where schemaname='ula' loop
    execute format('alter table ula.%I enable row level security',relation_name);
    execute format('revoke all on ula.%I from public, anon, authenticated',relation_name);
    execute format('grant select,insert,update,delete on ula.%I to service_role',relation_name);
    execute format('create policy backend on ula.%I for all to service_role using (true) with check (true)',relation_name);
  end loop;
end $$;
-- Only the verified owner's data is readable directly. Public reads stay behind Ula.
grant select on ula.profiles,ula.memberships,ula.trips,ula.notifications,ula.saves,ula.follows to authenticated;
create policy self on ula.profiles for select to authenticated using (auth_id = (select auth.uid()));
create policy own_membership on ula.memberships for select to authenticated
  using (departed_at is null and profile_id in (select id from ula.profiles));
create policy active_trips on ula.trips for select to authenticated
  using (id in (select trip_id from ula.memberships));
create policy own_inbox on ula.notifications for select to authenticated
  using (profile_id in (select id from ula.profiles));
create policy own_saves on ula.saves for select to authenticated
  using (profile_id in (select id from ula.profiles));
create policy own_follows on ula.follows for select to authenticated
  using (follower in (select id from ula.profiles));
commit;
