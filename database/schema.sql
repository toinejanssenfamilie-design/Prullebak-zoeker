-- Pinloo (eerst Binloo): toiletten van gebruikers, sterren, aanvullingen, vriendengroepen en "is hij er nog?".
-- De namen beginnen nog met binloo_. Dat ziet niemand, en zo blijft een oude versie van de app werken.
-- De website kan nooit zelf in de tabellen kijken of schrijven. Alles loopt via de functies onderaan;
-- die controleren plek, dubbelen, bevestigingen en limieten op de server. Opnieuw uitvoeren mag.
-- Geen accounts: elk toestel heeft een geheime code. Wij bewaren alleen de sha256 daarvan.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.secret (one boolean primary key default true check (one), salt text not null default gen_random_uuid()::text || gen_random_uuid()::text);
insert into private.secret default values on conflict do nothing;

create table if not exists private.spots (
  id         bigint generated always as identity primary key,
  type       text not null check (type in ('straat','container','glas','papier','plastic','hond','wc')),
  lat        double precision not null check (lat between 50.7 and 53.6),
  lon        double precision not null check (lon between 3.3 and 7.3),
  device     bytea,
  approved   boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists spots_place on private.spots (lat, lon);
create index if not exists spots_device on private.spots (device);
alter table private.spots drop constraint if exists spots_type_check;
alter table private.spots add constraint spots_type_check check (type in ('straat','container','glas','papier','plastic','hond','wc','water'));
create table if not exists private.confirms (
  spot       bigint not null references private.spots(id) on delete cascade,
  device     bytea not null,
  created_at timestamptz not null default now(),
  primary key (spot, device)
);
create index if not exists confirms_device on private.confirms (device);
-- target: het nummer van de bak in de app, zoals node/123, bgt/456 of mens/7
create table if not exists private.votes (
  target     text not null check (target ~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$'),
  device     bytea not null,
  gone       boolean not null,
  lat        double precision not null,
  lon        double precision not null,
  created_at timestamptz not null default now(),
  primary key (target, device)
);
create index if not exists votes_place on private.votes (lat, lon);
create index if not exists votes_device on private.votes (device);
alter table private.votes drop constraint if exists votes_target_check;
alter table private.votes add constraint votes_target_check check (target ~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$');
-- Vol of kapot. Vol telt 1 dag, kapot 30 dagen. Eén melding per toestel per bak.
create table if not exists private.reports (
  target     text not null check (target ~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$'),
  device     bytea not null,
  kind       text not null check (kind in ('vol', 'kapot')),
  lat        double precision not null,
  lon        double precision not null,
  created_at timestamptz not null default now(),
  primary key (target, device)
);
create index if not exists reports_place on private.reports (lat, lon);
create index if not exists reports_device on private.reports (device);
alter table private.reports enable row level security;
-- Hoe schoon is het toilet: 1 tot 5 sterren, één keer per toestel per toilet. Na 2 jaar telt het niet meer.
create table if not exists private.sterren (
  target     text not null check (target ~ '^(node|way|relation|bgt|gemeente|mens)/[0-9]{1,16}$'),
  device     bytea not null,
  ster       smallint not null check (ster between 1 and 5),
  lat        double precision not null,
  lon        double precision not null,
  created_at timestamptz not null default now(),
  primary key (target, device)
);
create index if not exists sterren_place on private.sterren (lat, lon);
create index if not exists sterren_device on private.sterren (device);
-- Wat een bezoeker weet: voor wie, wat het kost (in centen) en wanneer het open is.
create table if not exists private.aanvul (
  target     text not null check (target ~ '^(node|way|relation|bgt|gemeente|mens)/[0-9]{1,16}$'),
  device     bytea not null,
  voor       text check (voor in ('m', 'v', 'b')),
  prijs      int check (prijs between 0 and 1000),
  open       text check (open = '24/7' or open ~ '^([01][0-9]|2[0-3]):[0-5][0-9]-([01][0-9]|2[0-4]):[0-5][0-9]$'),
  lat        double precision not null,
  lon        double precision not null,
  created_at timestamptz not null default now(),
  primary key (target, device),
  check (voor is not null or prijs is not null or open is not null)
);
create index if not exists aanvul_place on private.aanvul (lat, lon);
create index if not exists aanvul_device on private.aanvul (device);
alter table private.sterren enable row level security; alter table private.aanvul enable row level security;
-- Alleen voor limieten. Het IP-adres staat er nooit in, alleen een versleutelde vorm. Na 2 dagen weg.
create table if not exists private.log (
  id     bigint generated always as identity primary key,
  device bytea not null, ip bytea not null, action text not null, spot bigint, at timestamptz not null default now()
);
create index if not exists log_device on private.log (device, action, at);
create index if not exists log_ip on private.log (ip, action, at);
create index if not exists log_at on private.log (at);

alter table private.secret enable row level security; alter table private.spots enable row level security;
alter table private.confirms enable row level security; alter table private.votes enable row level security;
alter table private.log enable row level security;
revoke all on all tables in schema private from public, anon, authenticated;

create or replace function private.meters(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 2 * 6371000 * asin(least(1, sqrt(power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2))))
$$;
-- Het adres komt van Cloudflare, niet van de bezoeker zelf.
create or replace function private.ip() returns bytea
language plpgsql stable security definer set search_path = '' as $$
declare h json := nullif(pg_catalog.current_setting('request.headers', true), '')::json; a text := coalesce(h ->> 'cf-connecting-ip', h ->> 'x-forwarded-for', 'onbekend');
begin
  if a ~ '^[0-9a-fA-F:]+$' and a like '%:%' then a := pg_catalog.host(pg_catalog.network(pg_catalog.set_masklen(a::pg_catalog.inet, 64))); end if;   -- IPv6: het hele thuisnetwerk telt als één
  return pg_catalog.sha256(pg_catalog.convert_to((select salt from private.secret) || a, 'UTF8'));
end $$;
-- Goede plek in Nederland, en een gps-signaal dat goed genoeg is.
create or replace function private.check_gps(p_lat double precision, p_lon double precision, p_acc double precision, p_max double precision) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_lat is null or p_lon is null or not (p_lat between 50.7 and 53.6) or not (p_lon between 3.3 and 7.3) then raise exception 'PLEK_ONGELDIG'; end if;
  if p_acc is null or p_acc = 'NaN' or p_acc < 0 or p_acc > p_max then raise exception 'GPS_ONNAUWKEURIG'; end if;
end $$;
-- Telt per toestel, per netwerk en in totaal. Het slot voorkomt dat gelijktijdige verzoeken erdoor glippen.
create or replace function private.limit_action(d bytea, a text, per_hour int, per_ip_day int, total_day int, s bigint default null) returns void
language plpgsql set search_path = '' as $$
declare i bytea := private.ip();
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('binloo:' || a));
  delete from private.log where at < now() - interval '2 days';
  if (select count(*) from private.log where device = d and action = a and at > now() - interval '1 hour') >= per_hour
    or (select count(*) from private.log where ip = i and action = a and at > now() - interval '1 day') >= per_ip_day
    or (select count(*) from private.log where action = a and at > now() - interval '1 day') >= total_day then raise exception 'TE_VAAK'; end if;
  insert into private.log (device, ip, action, spot) values (d, i, a, s);
end $$;

-- ============ functies voor de app ============
-- Alles in een gebied. Zegt nooit wie iets deed, en alleen datums, geen tijden.
create or replace function public.binloo_area(min_lat double precision, min_lon double precision, max_lat double precision, max_lon double precision, p_device text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d bytea := case when p_device is null and auth.uid() is null then null else private.device(p_device) end;
begin
  if min_lat is null or min_lon is null or max_lat is null or max_lon is null or not (max_lat - min_lat between 0 and 0.5) or not (max_lon - min_lon between 0 and 0.8) then raise exception 'GEBIED_TE_GROOT'; end if;
  return jsonb_build_object(
    'spots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'type', s.type, 'lat', s.lat, 'lon', s.lon, 'ok', s.approved, 'on', s.created_at::date, 'mine', coalesce(s.device = d, false))) from (
        (select * from private.spots where approved and lat between min_lat and max_lat and lon between min_lon and max_lon order by id limit 5000)
        union all
        (select * from private.spots where not approved and created_at > now() - interval '60 days' and lat between min_lat and max_lat and lon between min_lon and max_lon order by id desc limit 500)) s), '[]'::jsonb),
    'votes', coalesce((select jsonb_agg(jsonb_build_object('t', v.target, 'er', v.er, 'weg', v.weg, 'on', v.last, 'mine', v.mine)) from (
        select target, count(*) filter (where not gone) as er, count(*) filter (where gone) as weg, max(created_at) filter (where not gone)::date as last,
          case when bool_or(device = d and gone) then 'weg' when bool_or(device = d) then 'er' end as mine
        from private.votes where lat between min_lat and max_lat and lon between min_lon and max_lon and created_at > now() - interval '1 year'
        group by target order by max(created_at) desc limit 5000) v), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('t', r.target, 'vol', r.vol, 'kapot', r.kapot, 'on', r.last, 'mine', r.mine)) from (
        select target, count(*) filter (where kind = 'vol') as vol, count(*) filter (where kind = 'kapot') as kapot, (max(created_at) at time zone 'Europe/Amsterdam')::date as last, max(kind) filter (where device = d) as mine
        from private.reports where lat between min_lat and max_lat and lon between min_lon and max_lon and created_at > now() - case kind when 'vol' then interval '1 day' else interval '30 days' end
        group by target order by max(created_at) desc limit 5000) r), '[]'::jsonb),
    'sterren', coalesce((select jsonb_agg(jsonb_build_object('t', x.target, 'g', x.g, 'n', x.n, 'mijn', x.mijn)) from (
        select target, round(avg(ster), 1) as g, count(*) as n, max(ster) filter (where device = d) as mijn
        from private.sterren where lat between min_lat and max_lat and lon between min_lon and max_lon and created_at > now() - interval '2 years'
        group by target order by max(created_at) desc limit 5000) x), '[]'::jsonb),
    'infos', coalesce((select jsonb_agg(jsonb_build_object('t', x.target, 'voor', x.voor, 'prijs', x.prijs, 'open', x.open, 'n', x.n, 'mijn', x.mijn)) from (
        select target, mode() within group (order by voor) as voor, mode() within group (order by prijs) as prijs, mode() within group (order by open) as open, count(*) as n,
          (array_agg(jsonb_build_object('voor', voor, 'prijs', prijs, 'open', open)) filter (where device = d))[1] as mijn
        from private.aanvul where lat between min_lat and max_lat and lon between min_lon and max_lon and created_at > now() - interval '2 years'
        group by target order by max(created_at) desc limit 5000) x), '[]'::jsonb));
end $$;

-- Toevoegen: de plek is waar jij staat.
create or replace function public.binloo_add(p_device text, p_type text, p_lat double precision, p_lon double precision, p_accuracy double precision) returns bigint
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device); n bigint;
begin
  if p_type is null or p_type not in ('straat','container','glas','papier','plastic','hond','wc','water') then raise exception 'SOORT_ONGELDIG'; end if;
  perform private.check_gps(p_lat, p_lon, p_accuracy, 25);
  perform private.limit_action(d, 'add', 10, 40, 2000);
  if exists (select 1 from private.spots s where s.type = p_type and s.lat between p_lat - 0.0002 and p_lat + 0.0002 and s.lon between p_lon - 0.0004 and p_lon + 0.0004
      and (s.approved or s.created_at > now() - interval '60 days') and private.meters(s.lat, s.lon, p_lat, p_lon) <= 10) then raise exception 'DUBBEL'; end if;
  insert into private.spots (type, lat, lon, device) values (p_type, round(p_lat::numeric, 6), round(p_lon::numeric, 6), d) returning id into n;
  update private.log set spot = n where id = (select max(id) from private.log where device = d and action = 'add');
  return n;
end $$;

-- Eén ander toestel, op een ander netwerk en ter plekke, maakt een nieuwe plek definitief.
create or replace function public.binloo_confirm(p_device text, p_id bigint, p_lat double precision, p_lon double precision, p_accuracy double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device); s private.spots;
begin
  select * into s from private.spots where id = p_id for update;
  if not found then raise exception 'PLEK_WEG'; end if;
  if s.approved then return; end if;
  if s.device = d then raise exception 'EIGEN_PLEK'; end if;
  perform private.check_gps(p_lat, p_lon, p_accuracy, 50);
  if private.meters(s.lat, s.lon, p_lat, p_lon) > 50 then raise exception 'TE_VER'; end if;
  if exists (select 1 from private.log where action = 'add' and spot = p_id and ip = private.ip()) then raise exception 'ZELFDE_NETWERK'; end if;
  perform private.limit_action(d, 'confirm', 30, 100, 10000);
  insert into private.confirms (spot, device) values (p_id, d) on conflict do nothing;
  update private.spots set approved = true where id = p_id;
end $$;

-- Staat hij er nog? Eén stem per toestel per bak; opnieuw stemmen vervangt de oude.
create or replace function public.binloo_vote(p_device text, p_target text, p_gone boolean, p_lat double precision, p_lon double precision, p_user_lat double precision, p_user_lon double precision, p_accuracy double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device);
begin
  if p_gone is null or p_target is null or p_target !~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$' then raise exception 'STEM_ONGELDIG'; end if;
  perform private.check_gps(p_lat, p_lon, 0, 1); perform private.check_gps(p_user_lat, p_user_lon, p_accuracy, 50);
  if private.meters(p_lat, p_lon, p_user_lat, p_user_lon) > 50 then raise exception 'TE_VER'; end if;
  if p_gone and exists (select 1 from private.log where action = 'vote' and spot = pg_catalog.hashtextextended(p_target, 0) and ip = private.ip() and device <> d) then raise exception 'ZELFDE_NETWERK'; end if;
  perform private.limit_action(d, 'vote', 40, 150, 20000, pg_catalog.hashtextextended(p_target, 0));
  insert into private.votes (target, device, gone, lat, lon) values (p_target, d, p_gone, p_lat, p_lon)
  on conflict (target, device) do update set gone = excluded.gone, lat = excluded.lat, lon = excluded.lon, created_at = now();
end $$;

-- Meldt dat een bak of toilet vol of kapot is. 'goed' haalt alle meldingen van die plek weg, ook van anderen.
create or replace function public.binloo_report(p_device text, p_target text, p_kind text, p_lat double precision, p_lon double precision, p_user_lat double precision, p_user_lon double precision, p_accuracy double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device);
begin
  if p_kind is null or p_kind not in ('vol', 'kapot', 'goed') or p_target is null or p_target !~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$' then raise exception 'STEM_ONGELDIG'; end if;
  perform private.check_gps(p_lat, p_lon, 0, 1); perform private.check_gps(p_user_lat, p_user_lon, p_accuracy, 50);
  if private.meters(p_lat, p_lon, p_user_lat, p_user_lon) > 50 then raise exception 'TE_VER'; end if;
  perform private.limit_action(d, 'report', 20, 80, 10000);
  delete from private.reports where created_at < now() - interval '30 days' or p_kind = 'goed' and target = p_target and (device = d or created_at < now() - interval '3 days'
    or (select count(*) from private.reports x where x.target = p_target and x.device <> d) < 2);
  if p_kind = 'goed' then return; end if;
  insert into private.reports (target, device, kind, lat, lon) values (p_target, d, p_kind, p_lat, p_lon)
  on conflict (target, device) do update set kind = excluded.kind, lat = excluded.lat, lon = excluded.lon, created_at = now();
end $$;

-- Sterren geven kan alleen als je er staat. 0 haalt je eigen sterren weg.
create or replace function public.binloo_ster(p_device text, p_target text, p_ster int, p_lat double precision, p_lon double precision, p_user_lat double precision, p_user_lon double precision, p_accuracy double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device);
begin
  if p_ster is null or p_ster not between 0 and 5 or p_target is null or p_target !~ '^(node|way|relation|bgt|gemeente|mens)/[0-9]{1,16}$' then raise exception 'STEM_ONGELDIG'; end if;
  if p_ster = 0 then delete from private.sterren where target = p_target and device = d; return; end if;
  perform private.check_gps(p_lat, p_lon, 0, 1); perform private.check_gps(p_user_lat, p_user_lon, p_accuracy, 50);
  if private.meters(p_lat, p_lon, p_user_lat, p_user_lon) > 50 then raise exception 'TE_VER'; end if;
  perform private.limit_action(d, 'ster', 20, 60, 20000);
  insert into private.sterren (target, device, ster, lat, lon) values (p_target, d, p_ster, p_lat, p_lon)
  on conflict (target, device) do update set ster = excluded.ster, lat = excluded.lat, lon = excluded.lon, created_at = now();
end $$;
create or replace function public.binloo_aanvul(p_device text, p_target text, p_voor text, p_prijs int, p_open text, p_lat double precision, p_lon double precision, p_user_lat double precision, p_user_lon double precision, p_accuracy double precision) returns void
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device);
begin
  if p_target is null or p_target !~ '^(node|way|relation|bgt|gemeente|mens)/[0-9]{1,16}$' or p_voor is not null and p_voor not in ('m', 'v', 'b') then raise exception 'STEM_ONGELDIG'; end if;
  if p_prijs is not null and p_prijs not between 0 and 1000 then raise exception 'PRIJS_ONGELDIG'; end if;
  if p_open is not null and p_open <> '24/7' and p_open !~ '^([01][0-9]|2[0-3]):[0-5][0-9]-([01][0-9]|2[0-4]):[0-5][0-9]$' then raise exception 'TIJD_ONGELDIG'; end if;
  if p_voor is null and p_prijs is null and p_open is null then delete from private.aanvul where target = p_target and device = d; return; end if;
  perform private.check_gps(p_lat, p_lon, 0, 1); perform private.check_gps(p_user_lat, p_user_lon, p_accuracy, 50);
  if private.meters(p_lat, p_lon, p_user_lat, p_user_lon) > 50 then raise exception 'TE_VER'; end if;
  perform private.limit_action(d, 'aanvul', 20, 60, 20000);
  insert into private.aanvul (target, device, voor, prijs, open, lat, lon) values (p_target, d, p_voor, p_prijs, p_open, p_lat, p_lon)
  on conflict (target, device) do update set voor = excluded.voor, prijs = excluded.prijs, open = excluded.open, lat = excluded.lat, lon = excluded.lon, created_at = now();
end $$;

create or replace function public.binloo_remove(p_device text, p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.spots where id = p_id and device = private.device(p_device) and not approved;
  if not found then raise exception 'PLEK_WEG'; end if;
end $$;

-- ============ accounts ============ inloggen met Google via Supabase Auth. Niet verplicht.
-- Bewaarde bakken en telling, zodat ze op elke telefoon staan waar je inlogt.
create table if not exists private.accounts (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table private.accounts enable row level security;
revoke all on private.accounts from public, anon, authenticated;

-- Ben je ingelogd, dan telt je account en niet je toestel.
create or replace function private.device(p text) returns bytea
language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is not null then return pg_catalog.sha256(pg_catalog.convert_to('account:' || u::text, 'UTF8')); end if;
  if p is null or p !~ '^[0-9a-f]{32,64}$' then raise exception 'TOESTEL_ONGELDIG'; end if;
  return pg_catalog.sha256(pg_catalog.convert_to(p, 'UTF8'));
end $$;
create or replace function private.user_id() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from auth.users where id = auth.uid()) then raise exception 'NIET_INGELOGD'; end if;
  return auth.uid();
end $$;

create or replace function public.binloo_account() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin return (select data from private.accounts where user_id = private.user_id()); end $$;

create or replace function public.binloo_account_save(p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.user_id();
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 1000000 then raise exception 'TE_GROOT'; end if;
  insert into private.accounts (user_id, data) values (u, p_data) on conflict (user_id) do update set data = excluded.data, updated_at = now();
end $$;

-- Wat je op dit toestel toevoegde voordat je inlogde, hoort daarna bij je account.
create or replace function public.binloo_account_link(p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare a bytea; d bytea;
begin
  perform private.user_id(); a := private.device(null);
  if p_device is null or p_device !~ '^[0-9a-f]{32,64}$' then raise exception 'TOESTEL_ONGELDIG'; end if;
  d := pg_catalog.sha256(pg_catalog.convert_to(p_device, 'UTF8'));
  update private.spots set device = a where device = d;
  insert into private.votes (target, device, gone, lat, lon, created_at) select target, a, gone, lat, lon, created_at from private.votes where device = d on conflict do nothing;
  insert into private.confirms (spot, device, created_at) select spot, a, created_at from private.confirms where device = d on conflict do nothing;
  insert into private.reports (target, device, kind, lat, lon, created_at) select target, a, kind, lat, lon, created_at from private.reports where device = d on conflict do nothing;
  delete from private.reports where device = d;
  insert into private.sterren (target, device, ster, lat, lon, created_at) select target, a, ster, lat, lon, created_at from private.sterren where device = d on conflict do nothing;
  insert into private.aanvul (target, device, voor, prijs, open, lat, lon, created_at) select target, a, voor, prijs, open, lat, lon, created_at from private.aanvul where device = d on conflict do nothing;
  delete from private.sterren where device = d; delete from private.aanvul where device = d;
  delete from private.votes where device = d; delete from private.confirms where device = d;
  update private.log set device = a where device = d;
end $$;

-- Verwijdert het account en alles wat erbij hoort. Bevestigde plekken blijven staan, zonder maker.
create or replace function public.binloo_account_delete() returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.user_id();
begin
  perform public.binloo_wipe(null);
  delete from auth.users where id = u;
end $$;

-- Wis alles van dit toestel, of van je account als je bent ingelogd.
create or replace function public.binloo_wipe(p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare d bytea := private.device(p_device);
begin
  delete from private.reports where device = d; delete from private.sterren where device = d; delete from private.aanvul where device = d;
  if p_device ~ '^[0-9a-f]{32,64}$' then delete from private.groepleden where lid = pg_catalog.sha256(pg_catalog.convert_to(p_device, 'UTF8')); end if;
  delete from private.votes where device = d; delete from private.confirms where device = d;
  delete from private.spots where device = d and not approved; update private.spots set device = null where device = d;
  delete from private.log where device = d; delete from private.accounts where user_id = auth.uid(); delete from private.spelers where user_id = auth.uid();
end $$;

-- ============ accounts met naam en wachtwoord ============ (na het deel "accounts", vóór "rechten")
-- Alleen de Edge Function `account` (service_role) mag de dienst_-functies gebruiken.
-- Let op: noem ze NOOIT binloo_..., want de lus onderaan schema.sql zet alles met die naam open.
create table if not exists private.namen (
  naam    text primary key check (naam ~ '^[a-z0-9][a-z0-9_-]{1,18}[a-z0-9]$'),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  code    bytea not null            -- sha256 van de herstelcode (100 bits toeval)
);
-- Een naam die nu wordt aangemaakt. Zonder reservering kan niemand een adres op ons domein krijgen.
create table if not exists private.reservering (
  naam text primary key, user_id uuid not null unique, code bytea not null, at timestamptz not null default now()
);
-- Alleen voor limieten: ip en naam met geheim zout gehasht.
create table if not exists private.pogingen (
  id bigint generated always as identity primary key, actie text not null, ip bytea not null, naam bytea, at timestamptz not null default now()
);
create index if not exists pogingen_ip on private.pogingen (ip, actie, at);
create index if not exists pogingen_naam on private.pogingen (naam, actie, at);
create index if not exists pogingen_at on private.pogingen (at);
alter table private.namen enable row level security; alter table private.reservering enable row level security; alter table private.pogingen enable row level security;
revoke all on private.namen, private.reservering, private.pogingen from public, anon, authenticated;

create or replace function private.zout(p text) returns bytea language sql stable set search_path = '' as $$
  select pg_catalog.sha256(pg_catalog.convert_to((select salt from private.secret) || p, 'UTF8'))
$$;
-- IPv6: een huis heeft een heel /64-blok, dus dat telt als één adres.
create or replace function private.ip_hash(p text) returns bytea language plpgsql stable set search_path = '' as $$
declare i inet;
begin
  begin i := pg_catalog.btrim(p)::inet; exception when others then return private.zout('ip:onbekend'); end;
  if i is null then return private.zout('ip:onbekend'); end if;
  if pg_catalog.family(i) = 6 then i := pg_catalog.network(pg_catalog.set_masklen(i, 64)); end if;
  return private.zout('ip:' || i::text);
end $$;

-- Bewaakt auth.users. Doet niets bij adressen buiten ons domein (Google).
create or replace function private.naam_bewaker() returns trigger language plpgsql security definer set search_path = '' as $$
declare r private.reservering;
begin
  if tg_op = 'INSERT' then
    if coalesce(new.email, '') not ilike '%@gebruiker.binloo.invalid' then return null; end if;
    delete from private.reservering where user_id = new.id and naam || '@gebruiker.binloo.invalid' = new.email and at > now() - interval '2 minutes' returning * into r;
    if r.naam is null then raise exception 'NAAM_NIET_GERESERVEERD'; end if;
    insert into private.namen (naam, user_id, code) values (r.naam, r.user_id, r.code);
    return null;
  end if;
  if (new.email is distinct from old.email or coalesce(new.email_change, '') is distinct from coalesce(old.email_change, ''))
    and (coalesce(old.email, '') ilike '%@gebruiker.binloo.invalid' or coalesce(new.email, '') ilike '%@gebruiker.binloo.invalid' or coalesce(new.email_change, '') ilike '%@gebruiker.binloo.invalid')
  then raise exception 'ADRES_VAST'; end if;
  return null;
end $$;
drop trigger if exists binloo_naam_nieuw on auth.users;
create trigger binloo_naam_nieuw after insert on auth.users for each row execute function private.naam_bewaker();
drop trigger if exists binloo_naam_vast on auth.users;
create trigger binloo_naam_vast after update of email, email_change on auth.users for each row execute function private.naam_bewaker();

-- Deze functies geven een code terug in plaats van een fout: een fout zou ook de telling terugdraaien.
create or replace function public.dienst_account_reserveer(p_ip text, p_naam text, p_id uuid, p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare i bytea := private.ip_hash(p_ip);
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('binloo:account'));
  delete from private.pogingen where at < now() - interval '1 day'; delete from private.reservering where at < now() - interval '2 minutes';
  if (select count(*) from private.pogingen where actie = 'vraag' and ip = i and at > now() - interval '1 hour') >= 30
    or (select count(*) from private.pogingen where actie = 'maak' and ip = i) >= 20
    or (select count(*) from private.pogingen where actie = 'maak') >= 1000 then return 'TE_VAAK'; end if;
  insert into private.pogingen (actie, ip) values ('vraag', i);
  if exists (select 1 from private.namen where naam = p_naam) or exists (select 1 from private.reservering where naam = p_naam) then return 'NAAM_BEZET'; end if;
  insert into private.reservering (naam, user_id, code) values (p_naam, p_id, pg_catalog.decode(p_code, 'hex'));
  insert into private.pogingen (actie, ip) values ('maak', i);
  return 'OK';
end $$;
create or replace function public.dienst_account_vrij(p_id uuid) returns void
language sql security definer set search_path = '' as $$ delete from private.reservering where user_id = p_id $$;

-- Klopt de herstelcode? Onbekende naam en foute code geven hetzelfde antwoord.
-- Per naam tellen alleen foute codes, en een goede code werkt altijd: anders kan iemand jouw herstel blokkeren.
create or replace function public.dienst_account_herstel(p_ip text, p_naam text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i bytea := private.ip_hash(p_ip); n bytea := private.zout('naam:' || p_naam); u uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('binloo:account'));
  delete from private.pogingen where at < now() - interval '1 day';
  if (select count(*) from private.pogingen where actie = 'herstel' and ip = i and at > now() - interval '1 hour') >= 10 then return '{"fout":"TE_VAAK"}'; end if;
  insert into private.pogingen (actie, ip) values ('herstel', i);
  select user_id into u from private.namen where naam = p_naam and code = pg_catalog.decode(p_code, 'hex');
  if u is not null then return jsonb_build_object('id', u); end if;
  if (select count(*) from private.pogingen where actie = 'mis' and naam = n and at > now() - interval '1 hour') >= 20 then return '{"fout":"TE_VAAK"}'; end if;
  insert into private.pogingen (actie, ip, naam) values ('mis', i, n);
  return '{"fout":"HERSTEL_FOUT"}';
end $$;

-- Nieuwe herstelcode (p_code null: de oude blijft). p_uit: overal uitloggen. False als dit geen account met een naam is.
create or replace function public.dienst_account_zet(p_id uuid, p_code text, p_uit boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update private.namen set code = coalesce(pg_catalog.decode(p_code, 'hex'), code) where user_id = p_id;
  if not found then return false; end if;
  if p_uit then delete from auth.sessions where user_id = p_id; end if;
  return true;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'dienst\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ============ spel: Verover je stad ============
-- Alleen voor wie is ingelogd en zelf meedoet. De database geeft nooit terug wanneer iemand ergens was.
-- Een bak vervalt na 60 dagen: dan is hij weer van niemand, en blijft er geen oud spoor van je staan.
create table if not exists private.spelers (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  naam       text not null check (naam ~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,14}[A-Za-z0-9]$'),
  kleur      smallint not null check (kleur between 0 and 7),
  created_at timestamptz not null default now()
);
create unique index if not exists spelers_naam on private.spelers (lower(naam));
create table if not exists private.veroverd (
  target  text primary key check (target ~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$'),
  user_id uuid not null references private.spelers(user_id) on delete cascade,
  lat     double precision not null,
  lon     double precision not null,
  at      timestamptz not null default now()
);
create index if not exists veroverd_plek on private.veroverd (lat, lon);
create index if not exists veroverd_speler on private.veroverd (user_id, at);
alter table private.spelers enable row level security; alter table private.veroverd enable row level security;
revoke all on private.spelers, private.veroverd from public, anon, authenticated;

-- Wie ben ik in het spel? null als je niet meedoet.
create or replace function public.binloo_spel_ik() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.user_id();
begin
  return (select jsonb_build_object('naam', s.naam, 'kleur', s.kleur, 'teken', s.teken, 'stijl', s.stijl, 'team', (select t.naam from private.teams t where t.id = s.team), 'aantal', (select count(*) from private.veroverd v where v.user_id = u and v.at > now() - interval '60 days')) from private.spelers s where s.user_id = u);
end $$;

-- Meedoen, of je spelnaam en kleur wijzigen.
create or replace function public.binloo_spel_mee(p_naam text, p_kleur int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.user_id(); n text;
begin
  if p_kleur is null or p_kleur not between 0 and 7 then raise exception 'SPELNAAM_ONGELDIG'; end if;
  n := private.goede_naam(p_naam);
  perform private.limit_action(private.device(null), 'spelnaam', 10, 60, 5000);
  begin
    insert into private.spelers (user_id, naam, kleur) values (u, n, p_kleur) on conflict (user_id) do update set naam = excluded.naam, kleur = excluded.kleur;
  exception when unique_violation then raise exception 'SPELNAAM_BEZET'; end;
  return public.binloo_spel_ik();
end $$;

-- Stoppen: je naam en al je bakken gaan meteen weg.
create or replace function public.binloo_spel_stop() returns void
language plpgsql security definer set search_path = '' as $$
begin delete from private.spelers where user_id = private.user_id(); end $$;

-- Een bak veroveren. Je moet erbij staan, en je kunt niet sneller reizen dan een trein.
create or replace function public.binloo_spel_pak(p_target text, p_lat double precision, p_lon double precision, p_user_lat double precision, p_user_lon double precision, p_accuracy double precision) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.user_id(); o private.veroverd; l private.veroverd; van text;
begin
  if not exists (select 1 from private.spelers where user_id = u) then raise exception 'SPEEL_NIET_MEE'; end if;
  if p_target is null or p_target !~ '^(node|way|relation|bgt|heemstede|gemeente|mens)/[0-9]{1,16}$' then raise exception 'STEM_ONGELDIG'; end if;
  perform private.check_gps(p_lat, p_lon, 0, 1); perform private.check_gps(p_user_lat, p_user_lon, p_accuracy, 50);
  if private.meters(p_lat, p_lon, p_user_lat, p_user_lon) > 50 then raise exception 'TE_VER'; end if;
  perform private.limit_action(private.device(null), 'spel', 40, 300, 50000);
  delete from private.veroverd where at < now() - interval '60 days';
  select * into l from private.veroverd where user_id = u order by at desc limit 1;
  if found and private.meters(l.lat, l.lon, p_lat, p_lon) > 1000 + 45 * extract(epoch from now() - l.at) then raise exception 'TE_SNEL'; end if;
  select * into o from private.veroverd where target = p_target for update;
  if found then
    if private.meters(o.lat, o.lon, p_lat, p_lon) > 100 then raise exception 'STEM_ONGELDIG'; end if;   -- een bak verhuist niet
    if o.user_id <> u then select naam into van from private.spelers where user_id = o.user_id; end if;
  end if;
  insert into private.veroverd (target, user_id, lat, lon) values (p_target, u, p_lat, p_lon) on conflict (target) do update set user_id = excluded.user_id, at = now();
  return jsonb_build_object('nieuw', o.user_id is distinct from u, 'van', van, 'aantal', (select count(*) from private.veroverd where user_id = u));
end $$;

-- Van wie zijn de bakken in dit gebied? Geen tijden.
create or replace function public.binloo_spel_kaart(min_lat double precision, min_lon double precision, max_lat double precision, max_lon double precision) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if min_lat is null or min_lon is null or max_lat is null or max_lon is null or not (max_lat - min_lat between 0 and 0.2) or not (max_lon - min_lon between 0 and 0.3) then raise exception 'GEBIED_TE_GROOT'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('t', v.target, 'lat', v.lat, 'lon', v.lon, 'n', s.naam, 'k', s.kleur, 'v', s.teken, 's', s.stijl, 'g', (select t.naam from private.teams t where t.id = s.team), 'mine', coalesce(v.user_id = auth.uid(), false))) from (
    select * from private.veroverd where lat between min_lat and max_lat and lon between min_lon and max_lon and at > now() - interval '60 days' order by target limit 2000) v join private.spelers s using (user_id)), '[]'::jsonb);
end $$;

-- Ranglijst binnen 5 km van een punt, of van heel Nederland zonder punt.
create or replace function public.binloo_spel_top(p_lat double precision default null, p_lon double precision default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if (p_lat is null) <> (p_lon is null) then raise exception 'PLEK_ONGELDIG'; end if;
  if p_lat is not null then perform private.check_gps(p_lat, p_lon, 0, 1); end if;
  return (with n as (select v.user_id, count(*) as c from private.veroverd v where v.at > now() - interval '60 days'
        and (p_lat is null or v.lat between p_lat - 0.046 and p_lat + 0.046 and v.lon between p_lon - 0.075 and p_lon + 0.075 and private.meters(v.lat, v.lon, p_lat, p_lon) <= 5000) group by v.user_id),
      r as (select rank() over (order by n.c desc) as plek, n.c, s.naam, s.kleur, s.teken, s.stijl, coalesce(n.user_id = auth.uid(), false) as mine from n join private.spelers s using (user_id))
    select jsonb_build_object('spelers', (select count(*) from r), 'lijst', coalesce((select jsonb_agg(jsonb_build_object('plek', x.plek, 'aantal', x.c, 'naam', x.naam, 'kleur', x.kleur, 'teken', x.teken, 'stijl', x.stijl, 'mine', x.mine)) from (select * from r where plek <= 20 or mine order by plek, lower(naam) limit 40) x), '[]'::jsonb)));
end $$;

-- ============ Binloo Plus ============ eenmalig kopen, hoort bij je account
-- Alleen de server zet hier iets in: met de hand, of later de betaaldienst. Nooit een binloo_-functie die Plus geeft.
create table if not exists private.plus (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bron    text not null check (bron in ('gratis', 'gekocht')),
  sinds   timestamptz not null default now()
);
create table if not exists private.teams (
  id         bigint generated always as identity primary key,
  naam       text not null check (naam ~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,14}[A-Za-z0-9]$'),
  code       text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  maker      uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists teams_naam on private.teams (lower(naam));
create index if not exists teams_maker on private.teams (maker);
alter table private.spelers add column if not exists teken smallint not null default 0 check (teken between 0 and 8);
alter table private.spelers add column if not exists stijl smallint not null default 0 check (stijl between 0 and 4);
alter table private.spelers add column if not exists team bigint references private.teams(id) on delete set null;
create index if not exists spelers_team on private.spelers (team);
alter table private.plus enable row level security; alter table private.teams enable row level security;
revoke all on private.plus, private.teams from public, anon, authenticated;

create or replace function public.binloo_plus() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin return exists (select 1 from private.plus where user_id = private.user_id()); end $$;
create or replace function private.eis_plus() returns uuid
language plpgsql stable set search_path = '' as $$
declare u uuid := private.user_id();
begin
  if not exists (select 1 from private.plus where user_id = u) then raise exception 'GEEN_PLUS'; end if;
  if not exists (select 1 from private.spelers where user_id = u) then raise exception 'SPEEL_NIET_MEE'; end if;
  return u;
end $$;
-- Zelfde regels voor spelnamen en teamnamen.
create or replace function private.goede_naam(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare n text := pg_catalog.btrim(p); kaal text := pg_catalog.translate(lower(n), '013457_-', 'oieast');
begin
  if n is null or n !~ '^[A-Za-z0-9][A-Za-z0-9_-]{1,14}[A-Za-z0-9]$' or n !~ '[A-Za-z]' then raise exception 'SPELNAAM_ONGELDIG'; end if;
  if kaal ~ '(binloo|beheer|admin|moderator|kanker|tering|tyfus|hoer|neuk|flikker|mongool|nigg|neger|nazi|hitler|fuck|cunt|bitch|porn|rape|pedo)' then raise exception 'SPELNAAM_NIET_GOED'; end if;
  return n;
end $$;

-- Je eigen vlag: een teken en een versiering.
create or replace function public.binloo_spel_stijl(p_teken int, p_stijl int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.eis_plus();
begin
  if p_teken is null or p_stijl is null or p_teken not between 0 and 8 or p_stijl not between 0 and 4 then raise exception 'STIJL_ONGELDIG'; end if;
  update private.spelers set teken = p_teken, stijl = p_stijl where user_id = u;
  return public.binloo_spel_ik();
end $$;

-- Teams. Maken kan met Plus, meedoen met een code kan elke speler. Hooguit 10 mensen.
create or replace function public.binloo_team() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.user_id();
begin
  return (select jsonb_build_object('naam', t.naam, 'code', t.code, 'baas', coalesce(t.maker = u, false), 'leden', (select jsonb_agg(jsonb_build_object('naam', x.naam, 'kleur', x.kleur, 'teken', x.teken, 'stijl', x.stijl, 'aantal', x.c, 'mine', x.user_id = u) order by x.c desc, lower(x.naam))
      from (select s.*, (select count(*) from private.veroverd v where v.user_id = s.user_id and v.at > now() - interval '60 days') as c from private.spelers s where s.team = t.id) x))
    from private.teams t join private.spelers me on me.team = t.id where me.user_id = u);
end $$;
create or replace function public.binloo_team_maak(p_naam text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.eis_plus(); n text := private.goede_naam(p_naam); h bytea; c text := ''; k bigint;
begin
  if (select team from private.spelers where user_id = u) is not null then raise exception 'AL_IN_TEAM'; end if;
  perform private.limit_action(private.device(null), 'team', 5, 20, 1000);
  h := pg_catalog.sha256(pg_catalog.convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
  for i in 0..7 loop c := c || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(h, i) % 32 + 1, 1); end loop;
  begin insert into private.teams (naam, code, maker) values (n, c, u) returning id into k; exception when unique_violation then raise exception 'TEAMNAAM_BEZET'; end;
  update private.spelers set team = k where user_id = u;
  return public.binloo_team();
end $$;
create or replace function public.binloo_team_erbij(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.user_id(); t bigint;
begin
  if not exists (select 1 from private.spelers where user_id = u) then raise exception 'SPEEL_NIET_MEE'; end if;
  if (select team from private.spelers where user_id = u) is not null then raise exception 'AL_IN_TEAM'; end if;
  perform private.limit_action(private.device(null), 'teamcode', 10, 60, 5000);
  select id into t from private.teams where code = upper(pg_catalog.regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if t is null then return jsonb_build_object('fout', 'CODE_FOUT'); end if;   -- geen fout: dan zou de telling ook worden teruggedraaid
  if (select count(*) from private.spelers where team = t) >= 10 then raise exception 'TEAM_VOL'; end if;
  update private.spelers set team = t where user_id = u;
  return public.binloo_team();
end $$;
-- Weggaan. Gaat de maker weg, dan neemt een ander het over. Is het team leeg, dan verdwijnt het.
create or replace function private.team_opruimen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.team is null or tg_op = 'UPDATE' and new.team is not distinct from old.team then return null; end if;
  delete from private.teams t where t.id = old.team and not exists (select 1 from private.spelers s where s.team = t.id);
  update private.teams t set maker = (select s.user_id from private.spelers s where s.team = t.id order by s.created_at limit 1)
    where t.id = old.team and not exists (select 1 from private.spelers s where s.team = t.id and s.user_id = t.maker);
  return null;
end $$;
drop trigger if exists binloo_team_leeg on private.spelers;
create trigger binloo_team_leeg after delete or update of team on private.spelers for each row execute function private.team_opruimen();
create or replace function public.binloo_team_uit() returns void
language plpgsql security definer set search_path = '' as $$
begin update private.spelers set team = null where user_id = private.user_id(); end $$;
create or replace function public.binloo_team_top(p_lat double precision default null, p_lon double precision default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare eigen bigint := (select team from private.spelers where user_id = auth.uid());
begin
  if (p_lat is null) <> (p_lon is null) then raise exception 'PLEK_ONGELDIG'; end if;
  if p_lat is not null then perform private.check_gps(p_lat, p_lon, 0, 1); end if;
  return (with n as (select s.team, count(*) as c from private.veroverd v join private.spelers s using (user_id) where s.team is not null and v.at > now() - interval '60 days'
        and (p_lat is null or v.lat between p_lat - 0.046 and p_lat + 0.046 and v.lon between p_lon - 0.075 and p_lon + 0.075 and private.meters(v.lat, v.lon, p_lat, p_lon) <= 5000) group by s.team),
      r as (select rank() over (order by n.c desc) as plek, n.c, t.naam, coalesce(t.id = eigen, false) as mine from n join private.teams t on t.id = n.team)
    select coalesce((select jsonb_agg(jsonb_build_object('plek', x.plek, 'aantal', x.c, 'naam', x.naam, 'mine', x.mine)) from (select * from r where plek <= 20 or mine order by plek, lower(naam) limit 40) x), '[]'::jsonb));
end $$;

-- ============ betalen ============ alleen de Edge Function `betaal` (service_role) gebruikt dit. Creem doet het betalen; wij zien nooit een rekeningnummer.
create table if not exists private.betalingen (
  id      text primary key check (id ~ '^[a-z]{2,8}_[A-Za-z0-9]{4,60}$'),
  user_id uuid references auth.users(id) on delete set null,   -- de betaling zelf blijft staan voor de administratie
  stand   text not null default 'open' check (stand in ('open', 'betaald', 'mislukt', 'terug', 'anders')),
  test    boolean not null,
  at      timestamptz not null default now()
);
create index if not exists betalingen_wie on private.betalingen (user_id, at);
alter table private.betalingen enable row level security; revoke all on private.betalingen from public, anon, authenticated;
create or replace function public.dienst_betaal_mag(p_id uuid, p_test boolean) returns text
language plpgsql stable security definer set search_path = '' as $$
declare b text := (select bron from private.plus where user_id = p_id);
begin
  if p_test then if b is distinct from 'gratis' then return 'NIET_TE_KOOP'; end if; elsif b is not null then return 'HEEFT_AL'; end if;
  if (select count(*) from private.betalingen where user_id = p_id and at > now() - interval '1 hour') >= 10 then return 'TE_VAAK'; end if;
  return 'OK';
end $$;
create or replace function public.dienst_betaal_nieuw(p_id uuid, p_betaling text, p_test boolean) returns void
language sql security definer set search_path = '' as $$ insert into private.betalingen (id, user_id, test) values (p_betaling, p_id, p_test) $$;
create or replace function public.dienst_betaal_bekend(p_betaling text) returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from private.betalingen where id = p_betaling) $$;
create or replace function public.dienst_betaal_laatste(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$ select id from private.betalingen where user_id = p_id and at > now() - interval '1 day' order by at desc limit 1 $$;
-- Geeft de stand terug. Is het geld eenmaal terug, dan verandert dat niet meer.
create or replace function public.dienst_betaal_zet(p_id text, p_stand text, p_test boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare b private.betalingen;
begin
  update private.betalingen set stand = case when stand = 'terug' then stand else p_stand end where id = p_id and test = p_test returning * into b;
  if b.id is null or b.test or b.user_id is null then return b.stand; end if;   -- een test geeft nooit Plus
  if b.stand = 'betaald' then insert into private.plus (user_id, bron) values (b.user_id, 'gekocht') on conflict (user_id) do nothing;
  elsif b.stand = 'terug' and not exists (select 1 from private.betalingen where user_id = b.user_id and stand = 'betaald' and not test) then delete from private.plus where user_id = b.user_id and bron = 'gekocht'; end if;
  return b.stand;
end $$;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'dienst\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ============ vrienden terugvinden ============
-- Een groep stopt vanzelf. Van iedereen bewaren we alleen de laatste plek, nooit waar je was. Alleen de groep ziet die.
-- Een lid is een toestel (niet je account): je deelt de plek van deze telefoon.
create table if not exists private.groepen (
  id         bigint generated always as identity primary key,
  code       text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  maker      uuid references auth.users(id) on delete cascade,
  tot        timestamptz not null,
  punt_lat   double precision, punt_lon double precision,
  created_at timestamptz not null default now()
);
create index if not exists groepen_tot on private.groepen (tot);
create index if not exists groepen_maker on private.groepen (maker);
create table if not exists private.groepleden (
  lid        bytea primary key,
  groep      bigint not null references private.groepen(id) on delete cascade,
  nr         smallint not null,
  naam       text not null,
  lat        double precision, lon double precision, acc real,
  gezien     timestamptz,
  created_at timestamptz not null default now(),
  unique (groep, nr)
);
alter table private.groepen enable row level security; alter table private.groepleden enable row level security;
revoke all on private.groepen, private.groepleden, private.sterren, private.aanvul from public, anon, authenticated;

create or replace function private.lid(p text) returns bytea language plpgsql immutable set search_path = '' as $$
begin
  if p is null or p !~ '^[0-9a-f]{32,64}$' then raise exception 'TOESTEL_ONGELDIG'; end if;
  return pg_catalog.sha256(pg_catalog.convert_to(p, 'UTF8'));
end $$;
create or replace function private.roepnaam(p text) returns text language plpgsql immutable set search_path = '' as $$
declare n text := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p, '')), '\s+', ' ', 'g');
begin
  if n !~ '^[[:alnum:]][[:alnum:] ''._-]{0,14}[[:alnum:].]$' then raise exception 'NAAM_ONGELDIG'; end if;
  return n;
end $$;
-- Wat de groep ziet. De app laat zelf zien hoe oud een plek is.
create or replace function private.groep_stand(l bytea) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('code', g.code, 'tot', g.tot, 'nu', now(), 'baas', coalesce(g.maker = auth.uid(), false),
    'punt', case when g.punt_lat is not null then jsonb_build_object('lat', g.punt_lat, 'lon', g.punt_lon) end,
    'leden', (select jsonb_agg(jsonb_build_object('nr', x.nr, 'naam', x.naam, 'ik', x.lid = l, 'lat', x.lat, 'lon', x.lon, 'acc', round(x.acc), 'gezien', x.gezien) order by x.nr) from private.groepleden x where x.groep = g.id))
  from private.groepleden m join private.groepen g on g.id = m.groep where m.lid = l and g.tot > now()
$$;
create or replace function public.binloo_groep_maak(p_device text, p_naam text, p_uren int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l bytea := private.lid(p_device); u uuid := private.user_id(); n text := private.roepnaam(p_naam); h bytea; c text := ''; k bigint;
begin
  if not exists (select 1 from private.plus where user_id = u) then raise exception 'GEEN_PLUS'; end if;
  if p_uren is null or p_uren not between 1 and 72 then raise exception 'TIJD_ONGELDIG'; end if;
  perform private.limit_action(l, 'groep', 10, 40, 2000);
  delete from private.groepen where tot < now();
  delete from private.groepen where maker = u;   -- een groep tegelijk
  delete from private.groepleden where lid = l;
  h := pg_catalog.sha256(pg_catalog.convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
  for i in 0..7 loop c := c || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(h, i) % 32 + 1, 1); end loop;
  insert into private.groepen (code, maker, tot) values (c, u, now() + make_interval(hours => p_uren)) returning id into k;
  insert into private.groepleden (lid, groep, nr, naam) values (l, k, 0, n);
  return private.groep_stand(l);
end $$;
create or replace function public.binloo_groep_erbij(p_device text, p_code text, p_naam text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l bytea := private.lid(p_device); n text := private.roepnaam(p_naam); g bigint; k int;
begin
  perform private.limit_action(l, 'groepcode', 15, 200, 20000);
  select id into g from private.groepen where code = upper(pg_catalog.regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) and tot > now() for update;
  if g is null then return jsonb_build_object('fout', 'GROEP_WEG'); end if;   -- geen fout: dan zou de telling ook worden teruggedraaid
  if exists (select 1 from private.groepleden where lid = l and groep = g) then update private.groepleden set naam = n where lid = l; return private.groep_stand(l); end if;
  if (select count(*) from private.groepleden where groep = g) >= 20 then return jsonb_build_object('fout', 'GROEP_VOL'); end if;
  delete from private.groepleden where lid = l;
  select min(i) into k from pg_catalog.generate_series(0, 19) i where not exists (select 1 from private.groepleden x where x.groep = g and x.nr = i);
  insert into private.groepleden (lid, groep, nr, naam) values (l, g, k, n);
  return private.groep_stand(l);
end $$;
-- Je eigen plek doorgeven en die van de anderen terugkrijgen. Zonder plek kijk je alleen; p_stil haalt je plek weg.
create or replace function public.binloo_groep(p_device text, p_lat double precision default null, p_lon double precision default null, p_accuracy double precision default null, p_stil boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l bytea := private.lid(p_device);
begin
  if p_stil then update private.groepleden set lat = null, lon = null, acc = null where lid = l;
  elsif p_lat is not null then
    if not (p_lat between -90 and 90) or p_lon is null or not (p_lon between -180 and 180) or p_accuracy is null or p_accuracy = 'NaN' or p_accuracy < 0 then raise exception 'PLEK_ONGELDIG'; end if;
    update private.groepleden set lat = round(p_lat::numeric, 5), lon = round(p_lon::numeric, 5), acc = least(p_accuracy, 9999), gezien = now() where lid = l;
  end if;
  return private.groep_stand(l);
end $$;
-- Een plek om af te spreken, voor de hele groep. Leeg haalt hem weg.
create or replace function public.binloo_groep_punt(p_device text, p_lat double precision default null, p_lon double precision default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l bytea := private.lid(p_device);
begin
  if (p_lat is null) <> (p_lon is null) or p_lat is not null and (not (p_lat between -90 and 90) or not (p_lon between -180 and 180)) then raise exception 'PLEK_ONGELDIG'; end if;
  if not exists (select 1 from private.groepleden m join private.groepen g on g.id = m.groep where m.lid = l and g.tot > now()) then raise exception 'NIET_IN_GROEP'; end if;
  perform private.limit_action(l, 'groeppunt', 30, 300, 20000);
  update private.groepen set punt_lat = round(p_lat::numeric, 5), punt_lon = round(p_lon::numeric, 5) where id = (select groep from private.groepleden where lid = l);
  return private.groep_stand(l);
end $$;
-- Weggaan wist je plek meteen. De maker kan de hele groep stoppen; een lege groep verdwijnt.
create or replace function public.binloo_groep_uit(p_device text, p_alles boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare l bytea := private.lid(p_device); g bigint;
begin
  delete from private.groepen where tot < now();
  if p_alles then delete from private.groepen where maker = auth.uid(); end if;
  delete from private.groepleden where lid = l returning groep into g;
  delete from private.groepen x where x.id = g and not exists (select 1 from private.groepleden m where m.groep = x.id);
end $$;

-- Elk half uur: verlopen groepen en de plekken erin weg, ook als niemand de app opent. Alleen waar pg_cron bestaat (op Supabase).
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('groepen-opruimen', '*/30 * * * *', 'delete from private.groepen where tot < now()');
  end if;
end $$;

-- ============ rechten ============ alles dicht, daarna alleen de functies voor de app open
revoke execute on all functions in schema private from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'binloo\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
    if f::text not like '%binloo\_account%' then execute format('grant execute on function %s to anon', f); end if;
  end loop;
end $$;
