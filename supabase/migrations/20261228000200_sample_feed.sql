begin;
alter table ula.publications add column source_etag text;
create function public.ula_sample_feed()
returns table(source_etag text, snapshot jsonb)
language sql stable security invoker set search_path = ''
as $$
 select p.source_etag,p.snapshot from ula.publications p
 where p.kind='public' and p.listed and p.source_etag is not null
 and p.trip_id in ('20693479-9feb-4292-bbed-505b433cab97','4e171636-4089-445c-a054-bc18a9f88f55')
 and p.trip_id::text=p.snapshot->>'id'
 order by p.trip_id
$$;
revoke all on function public.ula_sample_feed() from public,anon,authenticated;
grant execute on function public.ula_sample_feed() to service_role;
notify pgrst,'reload schema';
commit;
