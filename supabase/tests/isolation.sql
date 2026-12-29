-- Run against a disposable local Supabase database after the staging migration.
begin;
insert into auth.users (id) values ('10000000-0000-4000-9000-000000000001'),('10000000-0000-4000-9000-000000000002');
set local role service_role;
insert into ula.profiles (id, auth_id, display_name) values
('20000000-0000-4000-9000-000000000001','10000000-0000-4000-9000-000000000001','A'),
('20000000-0000-4000-9000-000000000002','10000000-0000-4000-9000-000000000002','B');
insert into ula.trips(id,name,destination,stage,revision) values
('30000000-0000-4000-9000-000000000001','Visible','A','Planning',1),
('30000000-0000-4000-9000-000000000002','Hidden','B','Planning',1);
insert into ula.memberships(trip_id,member_id,profile_id,display_name,role) values
('30000000-0000-4000-9000-000000000001','ma','20000000-0000-4000-9000-000000000001','A','Leader'),
('30000000-0000-4000-9000-000000000002','mb','20000000-0000-4000-9000-000000000002','B','Leader');
set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-9000-000000000001';
do $$
begin
  if (select count(*) from ula.profiles) <> 1 or (select count(*) from ula.trips) <> 1
    or (select name from ula.trips limit 1) <> 'Visible'
    or has_table_privilege('authenticated','ula.messages','select')
    or has_table_privilege('authenticated','ula.trips','update')
    or has_schema_privilege('anon','ula','usage')
  then raise exception 'RLS or grants incorrect'; end if;
end $$;
set local role service_role;
update ula.memberships set departed_at=now() where member_id='ma';
set local role authenticated;
do $$
begin
  if exists(select 1 from ula.trips) then raise exception 'Departure did not revoke access'; end if;
end $$;
rollback;
