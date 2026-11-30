-- Bumi Nusantara: skema inti (A5)
-- Prinsip: uang dan kepemilikan hanya berubah lewat RPC server (migrasi 0002).
-- Hak akses dan RLS ditetapkan di migrasi 0005 (sesudah semua fungsi ada).

create extension if not exists pg_trgm with schema extensions;

-- ---------- Konfigurasi dan moderasi ----------

create table public.game_config (
  key   text primary key,
  value bigint not null,
  note  text
);

create table public.moderation_terms (
  term text primary key check (term = lower(term) and length(term) >= 3)
);

create table public.rate_limits (
  player_id    uuid        not null,
  action       text        not null,
  window_start timestamptz not null,
  hits         int         not null,
  primary key (player_id, action)
);

-- ---------- Pemain, dompet, audit ----------

create table public.players (
  id                uuid primary key references auth.users (id) on delete cascade,
  name              text not null,
  education_level   int  not null default 0 check (education_level between 0 and 10),
  last_daily_reward date,
  daily_streak      int  not null default 0,
  created_at        timestamptz not null default now(),
  constraint players_name_format check (name ~ '^[A-Za-z0-9 _.-]{3,24}$')
);

create table public.wallets (
  player_id  uuid primary key references public.players (id) on delete cascade,
  cash       bigint not null default 0 check (cash >= 0),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id            bigint generated always as identity primary key,
  player_id     uuid   not null references public.players (id) on delete cascade,
  kind          text   not null,
  amount        bigint not null,           -- perubahan saldo (negatif = keluar)
  balance_after bigint not null,
  ref           text,
  meta          jsonb  not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index transactions_player_idx on public.transactions (player_id, created_at desc);

-- ---------- Katalog ----------

create table public.jobs_catalog (
  id            text primary key,
  name          text   not null,
  min_education int    not null default 0,
  base_wage     bigint not null check (base_wage > 0),
  tier          int    not null default 1
);

create table public.education_catalog (
  id    text primary key,
  name  text   not null,
  level int    not null unique check (level > 0),
  cost  bigint not null check (cost >= 0)
);

create table public.vehicle_catalog (
  spec_id         text primary key,
  display_name    text    not null,
  price           bigint  not null check (price >= 0),
  fuel_capacity_l numeric not null check (fuel_capacity_l > 0)
);

create table public.fuel_prices (
  fuel_type       text primary key check (fuel_type in ('reguler', 'premium', 'solar')),
  price_per_liter bigint not null check (price_per_liter > 0)
);

create table public.region_price_index (
  region       text primary key,
  price_per_m2 bigint not null check (price_per_m2 > 0)
);

create table public.missions (
  id          text primary key,
  title       text   not null,
  description text   not null default '',
  reward      bigint not null default 0 check (reward >= 0),
  daily       boolean not null default false
);

create table public.npc_personas (
  id      text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  name    text not null,
  persona text not null
);

-- ---------- Progres pemain ----------

create table public.education (
  player_id    uuid not null references public.players (id) on delete cascade,
  education_id text not null references public.education_catalog (id),
  completed_at timestamptz not null default now(),
  primary key (player_id, education_id)
);

create table public.player_jobs (
  player_id     uuid primary key references public.players (id) on delete cascade,
  job_id        text not null references public.jobs_catalog (id),
  shifts_worked int  not null default 0,
  last_shift_at timestamptz
);

create table public.vehicles_owned (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references public.players (id) on delete cascade,
  spec_id    text not null references public.vehicle_catalog (spec_id),
  created_at timestamptz not null default now()
);
create index vehicles_owned_owner_idx on public.vehicles_owned (owner_id);

create table public.inventory_items (
  player_id uuid   not null references public.players (id) on delete cascade,
  item      text   not null,
  qty       bigint not null check (qty >= 0),
  primary key (player_id, item)
);

-- ---------- Indeks alamat dan properti ----------

-- Kolom mengikuti search-index A2 (name, address, kind, building_id, lat, lng).
-- area_m2 dan region TAMBAHAN dari A5: dipakai untuk harga properti (lihat docs/modules/backend.md).
create table public.geo_index (
  id          bigint generated always as identity primary key,
  name        text not null default '',
  address     text not null default '',
  kind        text not null default 'lainnya',
  building_id text unique,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  area_m2     real check (area_m2 is null or area_m2 > 0),
  region      text,
  search_text text generated always as (lower(coalesce(name, '') || ' ' || coalesce(address, ''))) stored
);
create index geo_index_trgm_idx on public.geo_index using gin (search_text extensions.gin_trgm_ops);
create index geo_index_latlng_idx on public.geo_index (lat, lng);

create table public.properties (
  building_id  text primary key references public.geo_index (building_id), -- satu bangunan, satu pemilik
  owner_id     uuid   not null references public.players (id),
  display_name text,
  price_paid   bigint not null check (price_paid >= 0),
  acquired_at  timestamptz not null default now()
);
create index properties_owner_idx on public.properties (owner_id);

create table public.listings (
  id          uuid primary key default gen_random_uuid(),
  building_id text   not null references public.properties (building_id) on delete cascade,
  seller_id   uuid   not null references public.players (id),
  kind        text   not null check (kind in ('sale', 'rent')),
  price       bigint not null check (price > 0),   -- harga jual, atau harga sewa per hari
  created_at  timestamptz not null default now(),
  unique (building_id, kind)
);

create table public.rentals (
  id          uuid primary key default gen_random_uuid(),
  building_id text   not null references public.properties (building_id) on delete cascade,
  tenant_id   uuid   not null references public.players (id),
  owner_id    uuid   not null references public.players (id),
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz not null,
  total_paid  bigint not null check (total_paid > 0)
);
create index rentals_building_idx on public.rentals (building_id, ends_at);

create table public.businesses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.players (id) on delete cascade,
  building_id text references public.properties (building_id) on delete set null,
  name        text not null check (length(name) between 3 and 40),
  created_at  timestamptz not null default now()
);

create table public.employees (
  id              uuid primary key default gen_random_uuid(),
  business_id     uuid not null references public.businesses (id) on delete cascade,
  player_id       uuid references public.players (id) on delete cascade,
  npc_id          text,
  wage_per_shift  bigint not null check (wage_per_shift >= 0),
  hired_at        timestamptz not null default now(),
  check ((player_id is not null)::int + (npc_id is not null)::int = 1)
);

-- ---------- Politik ----------

create table public.parties (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(name) between 3 and 40),
  founder_id uuid not null references public.players (id),
  created_at timestamptz not null default now()
);

create table public.elections (
  id        uuid primary key default gen_random_uuid(),
  level     text not null check (level in ('rt', 'kota', 'provinsi', 'presiden')),
  title     text not null,
  region    text,
  starts_at timestamptz not null,
  ends_at   timestamptz not null,
  check (ends_at > starts_at)
);

create table public.candidates (
  id          uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.elections (id) on delete cascade,
  player_id   uuid not null references public.players (id),
  party_id    uuid references public.parties (id),
  unique (election_id, player_id),
  unique (id, election_id)
);

create table public.votes (
  election_id  uuid not null,
  voter_id     uuid not null references public.players (id) on delete cascade,
  candidate_id uuid not null,
  voted_at     timestamptz not null default now(),
  primary key (election_id, voter_id),                       -- satu suara per pemilu
  foreign key (candidate_id, election_id) references public.candidates (id, election_id)
);

-- ---------- Pasar dan saham ----------

create table public.market_items (
  item       text primary key,
  kind       text    not null check (kind in ('barang', 'saham')),
  base_price bigint  not null check (base_price > 0),
  volatility numeric not null default 0.02 check (volatility >= 0 and volatility <= 0.5),
  reversion  numeric not null default 0.10 check (reversion >= 0 and reversion <= 1),
  min_price  bigint  not null check (min_price > 0),
  max_price  bigint  not null,
  check (max_price >= min_price and base_price between min_price and max_price)
);

create table public.market_prices (
  item        text        not null references public.market_items (item) on delete cascade,
  tick_at     timestamptz not null,
  price       bigint      not null check (price > 0),
  event_label text,
  primary key (item, tick_at)
);

create table public.market_events (
  id         int generated always as identity primary key,
  label      text    not null,
  applies_to text    not null check (applies_to in ('barang', 'saham', 'semua')),
  shock_min  numeric not null,
  shock_max  numeric not null,
  weight     int     not null default 1 check (weight > 0),
  check (shock_max >= shock_min)
);

-- ---------- Laporan dan penyembunyian bangunan ----------

create table public.admins (
  player_id uuid primary key references public.players (id) on delete cascade
);

create table public.reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null references public.players (id) on delete cascade,
  building_id text not null references public.geo_index (building_id) on delete cascade,
  reason      text not null check (reason in ('rumah_pribadi', 'lokasi_sensitif', 'data_salah', 'lainnya')),
  detail      text check (detail is null or length(detail) <= 500),
  status      text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  created_at  timestamptz not null default now(),
  resolved_by uuid references public.players (id),
  resolved_at timestamptz
);
create unique index reports_one_open_per_reporter on public.reports (reporter_id, building_id) where status = 'open';
create index reports_building_idx on public.reports (building_id, status);

create table public.hidden_buildings (
  building_id text primary key references public.geo_index (building_id) on delete cascade,
  reason      text,
  hidden_by   uuid references public.players (id),   -- null = disembunyikan otomatis
  hidden_at   timestamptz not null default now()
);

-- ---------- NPC ----------

create table public.npc_cache (
  cache_key  text primary key,
  npc_id     text not null,
  reply      text not null,
  emotion    text not null,
  hits       int  not null default 0,
  created_at timestamptz not null default now()
);
create index npc_cache_created_idx on public.npc_cache (created_at);

-- ---------- Penjaga ----------

-- Transaksi adalah catatan audit: tidak boleh diubah.
create function public.transactions_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'transactions_immutable';
end $$;
create trigger transactions_no_update before update on public.transactions
  for each row execute function public.transactions_immutable();

create function public.contains_blocked_term(p_text text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.moderation_terms t where position(t.term in lower(p_text)) > 0);
$$;

create function public.players_name_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.contains_blocked_term(new.name) then
    raise exception 'name_not_allowed';
  end if;
  return new;
end $$;
create trigger players_name_guard before insert or update of name on public.players
  for each row execute function public.players_name_guard();

create function public._cfg(p_key text, p_default bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select c.value from public.game_config c where c.key = p_key), p_default);
$$;

-- Pemain baru: profil, dompet awal, dan catatan audit.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_start bigint := public._cfg('start_cash', 1000000);
begin
  insert into public.players (id, name)
  values (new.id, 'Pemain-' || substr(replace(new.id::text, '-', ''), 1, 6));
  insert into public.wallets (player_id, cash) values (new.id, v_start);
  insert into public.transactions (player_id, kind, amount, balance_after, ref)
  values (new.id, 'signup_bonus', v_start, v_start, null);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
