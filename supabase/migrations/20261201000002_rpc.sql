-- Bumi Nusantara: RPC server (A5)
-- Semua RPC: SECURITY DEFINER, search_path dikunci, identitas dari auth.uid(),
-- masukan divalidasi, laju dibatasi, perubahan uang dicatat di `transactions`.
-- Galat dilempar sebagai `raise exception '<kode>'`; klien memetakan kode ke pesan Indonesia.
-- Hak EXECUTE diatur di migrasi 0005.

-- ---------- Helper internal (tidak dapat dipanggil klien) ----------

create function public._uid() returns uuid
language plpgsql stable as $$
declare
  v uuid := auth.uid();
begin
  if v is null then
    raise exception 'not_authenticated';
  end if;
  return v;
end $$;

create function public._is_admin(p_player uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.admins a where a.player_id = p_player);
$$;

-- Batas laju jendela tetap per (pemain, aksi).
create function public._rate_limit(p_player uuid, p_action text, p_max int, p_window_s int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_hits int;
begin
  insert into public.rate_limits as r (player_id, action, window_start, hits)
  values (p_player, p_action, now(), 1)
  on conflict (player_id, action) do update set
    window_start = case when r.window_start <= now() - make_interval(secs => p_window_s)
                        then now() else r.window_start end,
    hits = case when r.window_start <= now() - make_interval(secs => p_window_s)
                then 1 else r.hits + 1 end
  returning r.hits into v_hits;
  if v_hits > p_max then
    raise exception 'rate_limited';
  end if;
end $$;

-- Untuk Edge Function (service role): mengembalikan false bila melewati batas.
create function public.rate_limit_hit(p_player uuid, p_action text, p_max int, p_window_s int) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._rate_limit(p_player, p_action, p_max, p_window_s);
  return true;
exception when raise_exception then
  if sqlerrm = 'rate_limited' then
    return false;
  end if;
  raise;
end $$;

-- Satu-satunya jalan mengubah saldo. Saldo tidak boleh negatif (CHECK di tabel).
create function public._apply_cash(
  p_player uuid, p_delta bigint, p_kind text, p_ref text default null, p_meta jsonb default '{}'::jsonb
) returns bigint
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cash bigint;
begin
  update public.wallets set cash = cash + p_delta, updated_at = now()
   where player_id = p_player
   returning cash into v_cash;
  if not found then
    raise exception 'wallet_missing';
  end if;
  insert into public.transactions (player_id, kind, amount, balance_after, ref, meta)
  values (p_player, p_kind, p_delta, v_cash, p_ref, coalesce(p_meta, '{}'::jsonb));
  return v_cash;
exception when check_violation then
  raise exception 'insufficient_funds';
end $$;

create function public._check_building_id(p_id text) returns void
language plpgsql immutable as $$
begin
  if p_id is null or length(p_id) not between 1 and 64 or p_id !~ '^[A-Za-z0-9_:.-]+$' then
    raise exception 'invalid_input';
  end if;
end $$;

-- Harga dasar = luas footprint x indeks harga wilayah (Rupiah per m2).
create function public._property_price(p_building text) returns bigint
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_area   numeric;
  v_region text;
  v_index  bigint;
begin
  select g.area_m2, g.region into v_area, v_region
    from public.geo_index g where g.building_id = p_building;
  if not found then
    raise exception 'building_unknown';
  end if;
  v_area := coalesce(v_area, public._cfg('default_area_m2', 36));
  select r.price_per_m2 into v_index from public.region_price_index r where r.region = v_region;
  if v_index is null then
    select r.price_per_m2 into v_index from public.region_price_index r where r.region = 'default';
  end if;
  if v_index is null then
    v_index := 2000;
  end if;
  return greatest(1000, round(v_area * v_index))::bigint;
end $$;

create function public._property_card(p_building text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_geo   public.geo_index%rowtype;
  v_owner uuid;
  v_oname text;
  v_sale  bigint;
  v_rent  bigint;
begin
  select * into v_geo from public.geo_index g where g.building_id = p_building;
  if not found then
    raise exception 'building_unknown';
  end if;
  if exists (select 1 from public.hidden_buildings h where h.building_id = p_building) then
    raise exception 'building_hidden';
  end if;
  select p.owner_id, pl.name into v_owner, v_oname
    from public.properties p join public.players pl on pl.id = p.owner_id
   where p.building_id = p_building;
  select l.price into v_sale from public.listings l where l.building_id = p_building and l.kind = 'sale';
  select l.price into v_rent from public.listings l where l.building_id = p_building and l.kind = 'rent';
  return jsonb_build_object(
    'buildingId', p_building,
    'addr', coalesce(nullif(v_geo.address, ''), nullif(v_geo.name, ''), 'Tanpa alamat'),
    'areaM2', coalesce(v_geo.area_m2, public._cfg('default_area_m2', 36)),
    'price', coalesce(v_sale, public._property_price(p_building)),
    'ownerId', v_owner,
    'ownerName', v_oname,
    'forSale', v_sale is not null,
    'rentPerDay', v_rent
  );
end $$;

-- ---------- Profil ----------

create function public.get_profile() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := public._uid();
  v_res  jsonb;
begin
  select jsonb_build_object('id', p.id, 'name', p.name, 'cash', w.cash,
                            'educationLevel', p.education_level)
    into v_res
    from public.players p join public.wallets w on w.player_id = p.id
   where p.id = v_uid;
  if v_res is null then
    raise exception 'profile_missing';
  end if;
  return v_res;
end $$;

-- ---------- Uang ----------

create function public.spend(p_amount bigint, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := public._uid();
  v_cash bigint;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'invalid_amount';
  end if;
  if p_reason is null or length(p_reason) not between 1 and 100 then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'spend', 60, 60);
  v_cash := public._apply_cash(v_uid, -p_amount, 'spend', p_reason);
  return jsonb_build_object('cash', v_cash);
end $$;

create function public.transfer(p_to uuid, p_amount bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := public._uid();
  v_cash bigint;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'invalid_amount';
  end if;
  if p_to is null or p_to = v_uid then
    raise exception 'invalid_recipient';
  end if;
  perform public._rate_limit(v_uid, 'transfer', 20, 60);
  perform 1 from public.players pl where pl.id = p_to;
  if not found then
    raise exception 'recipient_not_found';
  end if;
  -- kunci kedua dompet dengan urutan tetap agar tidak deadlock
  perform 1 from public.wallets w where w.player_id in (v_uid, p_to) order by w.player_id for update;
  v_cash := public._apply_cash(v_uid, -p_amount, 'transfer_out', p_to::text);
  perform public._apply_cash(p_to, p_amount, 'transfer_in', v_uid::text);
  return jsonb_build_object('cash', v_cash);
end $$;

create function public.claim_daily_reward() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid    uuid := public._uid();
  v_today  date := (now() at time zone 'Asia/Jakarta')::date;
  v_last   date;
  v_streak int;
  v_reward bigint;
  v_cash   bigint;
begin
  select pl.last_daily_reward, pl.daily_streak into v_last, v_streak
    from public.players pl where pl.id = v_uid for update;
  if v_last = v_today then
    raise exception 'already_claimed';
  end if;
  v_streak := case when v_last = v_today - 1 then v_streak + 1 else 1 end;
  v_reward := public._cfg('daily_reward_base', 20000) + 5000 * least(v_streak - 1, 6);
  update public.players set last_daily_reward = v_today, daily_streak = v_streak where id = v_uid;
  v_cash := public._apply_cash(v_uid, v_reward, 'daily_reward', v_today::text,
                               jsonb_build_object('streak', v_streak));
  return jsonb_build_object('cash', v_cash, 'reward', v_reward, 'streak', v_streak);
end $$;

-- ---------- Properti ----------

create function public.get_property_card(p_building_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._uid();
begin
  perform public._check_building_id(p_building_id);
  perform public._rate_limit(v_uid, 'property_card', 120, 60);
  return public._property_card(p_building_id);
end $$;

create function public.buy_property(p_building_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := public._uid();
  v_prop    public.properties%rowtype;
  v_listing public.listings%rowtype;
  v_price   bigint;
begin
  perform public._check_building_id(p_building_id);
  perform public._rate_limit(v_uid, 'buy_property', 10, 60);
  if exists (select 1 from public.hidden_buildings h where h.building_id = p_building_id) then
    raise exception 'building_hidden';
  end if;
  if not exists (select 1 from public.geo_index g where g.building_id = p_building_id) then
    raise exception 'building_unknown';
  end if;

  select * into v_prop from public.properties p where p.building_id = p_building_id for update;
  if found then
    -- sudah dimiliki: hanya bisa dibeli dari pemilik bila ada listing jual
    if v_prop.owner_id = v_uid then
      raise exception 'already_yours';
    end if;
    select * into v_listing from public.listings l
     where l.building_id = p_building_id and l.kind = 'sale' for update;
    if not found then
      raise exception 'already_owned';
    end if;
    v_price := v_listing.price;
    perform 1 from public.wallets w where w.player_id in (v_uid, v_prop.owner_id) order by w.player_id for update;
    perform public._apply_cash(v_uid, -v_price, 'buy_property', p_building_id);
    perform public._apply_cash(v_prop.owner_id, v_price, 'sell_property', p_building_id);
    update public.properties
       set owner_id = v_uid, price_paid = v_price, acquired_at = now()
     where building_id = p_building_id;
    delete from public.listings where building_id = p_building_id;
  else
    v_price := public._property_price(p_building_id);
    begin
      insert into public.properties (building_id, owner_id, price_paid)
      values (p_building_id, v_uid, v_price);
    exception when unique_violation then
      raise exception 'already_owned';
    end;
    perform public._apply_cash(v_uid, -v_price, 'buy_property', p_building_id);
  end if;
  return public._property_card(p_building_id);
end $$;

create function public.list_property(p_building_id text, p_kind text, p_price bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._uid();
begin
  perform public._check_building_id(p_building_id);
  if p_kind is null or p_kind not in ('sale', 'rent') then
    raise exception 'invalid_input';
  end if;
  if p_price is null or p_price <= 0 or p_price > 1000000000000 then
    raise exception 'invalid_amount';
  end if;
  perform public._rate_limit(v_uid, 'list_property', 30, 60);
  perform 1 from public.properties p where p.building_id = p_building_id and p.owner_id = v_uid for update;
  if not found then
    raise exception 'not_owner';
  end if;
  insert into public.listings as l (building_id, seller_id, kind, price)
  values (p_building_id, v_uid, p_kind, p_price)
  on conflict (building_id, kind) do update set price = excluded.price, seller_id = excluded.seller_id;
  return public._property_card(p_building_id);
end $$;

create function public.cancel_listing(p_building_id text, p_kind text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._uid();
begin
  perform public._check_building_id(p_building_id);
  if p_kind is null or p_kind not in ('sale', 'rent') then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'list_property', 30, 60);
  perform 1 from public.properties p where p.building_id = p_building_id and p.owner_id = v_uid for update;
  if not found then
    raise exception 'not_owner';
  end if;
  delete from public.listings where building_id = p_building_id and kind = p_kind;
  return public._property_card(p_building_id);
end $$;

create function public.rent_property(p_building_id text, p_days int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid     uuid := public._uid();
  v_prop    public.properties%rowtype;
  v_listing public.listings%rowtype;
  v_total   bigint;
begin
  perform public._check_building_id(p_building_id);
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'rent_property', 10, 60);
  select * into v_prop from public.properties p where p.building_id = p_building_id for update;
  if not found then
    raise exception 'not_listed';
  end if;
  if v_prop.owner_id = v_uid then
    raise exception 'own_property';
  end if;
  select * into v_listing from public.listings l
   where l.building_id = p_building_id and l.kind = 'rent' for update;
  if not found then
    raise exception 'not_listed';
  end if;
  if exists (select 1 from public.rentals r where r.building_id = p_building_id and r.ends_at > now()) then
    raise exception 'already_rented';
  end if;
  v_total := v_listing.price * p_days;
  perform 1 from public.wallets w where w.player_id in (v_uid, v_prop.owner_id) order by w.player_id for update;
  perform public._apply_cash(v_uid, -v_total, 'rent_property', p_building_id,
                             jsonb_build_object('days', p_days));
  perform public._apply_cash(v_prop.owner_id, v_total, 'rent_income', p_building_id,
                             jsonb_build_object('days', p_days));
  insert into public.rentals (building_id, tenant_id, owner_id, ends_at, total_paid)
  values (p_building_id, v_uid, v_prop.owner_id, now() + make_interval(days => p_days), v_total);
  return public._property_card(p_building_id);
end $$;

-- ---------- Kendaraan dan BBM ----------

create function public.refuel(p_liters numeric, p_fuel text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := public._uid();
  v_price bigint;
  v_cost  bigint;
  v_cash  bigint;
begin
  if p_liters is null or p_liters <= 0 or p_liters > 200 then
    raise exception 'invalid_amount';
  end if;
  if p_fuel is null or p_fuel not in ('reguler', 'premium', 'solar') then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'refuel', 30, 60);
  select f.price_per_liter into v_price from public.fuel_prices f where f.fuel_type = p_fuel;
  if v_price is null then
    raise exception 'price_unavailable';
  end if;
  v_cost := greatest(1, round(p_liters * v_price))::bigint;
  v_cash := public._apply_cash(v_uid, -v_cost, 'refuel', p_fuel,
                               jsonb_build_object('liters', p_liters, 'fuel', p_fuel));
  return jsonb_build_object('cash', v_cash, 'cost', v_cost);
end $$;

create function public.buy_vehicle(p_spec_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := public._uid();
  v_price bigint;
  v_id    uuid;
  v_cash  bigint;
begin
  if p_spec_id is null or p_spec_id !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'buy_vehicle', 10, 60);
  select c.price into v_price from public.vehicle_catalog c where c.spec_id = p_spec_id;
  if v_price is null then
    raise exception 'vehicle_unknown';
  end if;
  if (select count(*) from public.vehicles_owned o where o.owner_id = v_uid) >= public._cfg('max_vehicles', 20) then
    raise exception 'garage_full';
  end if;
  v_cash := public._apply_cash(v_uid, -v_price, 'buy_vehicle', p_spec_id);
  insert into public.vehicles_owned (owner_id, spec_id) values (v_uid, p_spec_id) returning id into v_id;
  return jsonb_build_object('cash', v_cash, 'vehicleId', v_id, 'specId', p_spec_id);
end $$;

-- ---------- Karier dan pendidikan ----------

create function public.work_shift(p_job_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid      uuid := public._uid();
  v_job      public.jobs_catalog%rowtype;
  v_edu      int;
  v_last     timestamptz;
  v_cooldown bigint := public._cfg('shift_cooldown_s', 600);
  v_wage     bigint;
  v_cash     bigint;
begin
  if p_job_id is null or p_job_id !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_input';
  end if;
  select * into v_job from public.jobs_catalog j where j.id = p_job_id;
  if not found then
    raise exception 'job_unknown';
  end if;
  -- kunci baris pemain: dua shift paralel diserialisasi
  select pl.education_level into v_edu from public.players pl where pl.id = v_uid for update;
  if v_edu < v_job.min_education then
    raise exception 'education_required';
  end if;
  select pj.last_shift_at into v_last from public.player_jobs pj where pj.player_id = v_uid;
  if v_last is not null and v_last > now() - make_interval(secs => v_cooldown::double precision) then
    raise exception 'shift_cooldown';
  end if;
  -- gaji = gaji dasar + 10% per tingkat pendidikan di atas syarat
  v_wage := round(v_job.base_wage * (1 + 0.10 * greatest(v_edu - v_job.min_education, 0)))::bigint;
  insert into public.player_jobs as pj (player_id, job_id, shifts_worked, last_shift_at)
  values (v_uid, p_job_id, 1, now())
  on conflict (player_id) do update
    set job_id = excluded.job_id, shifts_worked = pj.shifts_worked + 1, last_shift_at = now();
  v_cash := public._apply_cash(v_uid, v_wage, 'work_shift', p_job_id,
                               jsonb_build_object('education', v_edu));
  return jsonb_build_object('cash', v_cash, 'earned', v_wage);
end $$;

create function public.study_education(p_education_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := public._uid();
  v_edu  public.education_catalog%rowtype;
  v_cur  int;
  v_cash bigint;
begin
  if p_education_id is null or p_education_id !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'study', 10, 60);
  select * into v_edu from public.education_catalog e where e.id = p_education_id;
  if not found then
    raise exception 'education_unknown';
  end if;
  select pl.education_level into v_cur from public.players pl where pl.id = v_uid for update;
  if v_edu.level <= v_cur then
    raise exception 'education_done';
  end if;
  if v_edu.level <> v_cur + 1 then
    raise exception 'education_order';
  end if;
  v_cash := public._apply_cash(v_uid, -v_edu.cost, 'study', p_education_id);
  insert into public.education (player_id, education_id) values (v_uid, p_education_id);
  update public.players set education_level = v_edu.level where id = v_uid;
  return jsonb_build_object('cash', v_cash, 'educationLevel', v_edu.level);
end $$;

-- ---------- Pasar ----------

create function public.get_market_prices() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_res jsonb;
begin
  perform public._uid();
  select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'price', x.price) order by x.item), '[]'::jsonb)
    into v_res
    from (select distinct on (mp.item) mp.item, mp.price
            from public.market_prices mp
           order by mp.item, mp.tick_at desc) x;
  return v_res;
end $$;

create function public.place_order_market(p_item text, p_side text, p_qty int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid   uuid := public._uid();
  v_price bigint;
  v_total bigint;
  v_cash  bigint;
  v_held  bigint;
begin
  if p_item is null or length(p_item) not between 1 and 60 then
    raise exception 'invalid_input';
  end if;
  if p_side is null or p_side not in ('buy', 'sell') then
    raise exception 'invalid_input';
  end if;
  if p_qty is null or p_qty < 1 or p_qty > 100000 then
    raise exception 'invalid_amount';
  end if;
  perform public._rate_limit(v_uid, 'market_order', 60, 60);
  if not exists (select 1 from public.market_items m where m.item = p_item) then
    raise exception 'item_unknown';
  end if;
  select mp.price into v_price from public.market_prices mp
   where mp.item = p_item order by mp.tick_at desc limit 1;
  if v_price is null then
    raise exception 'price_unavailable';
  end if;
  v_total := v_price * p_qty;
  if p_side = 'buy' then
    v_cash := public._apply_cash(v_uid, -v_total, 'market_buy', p_item,
                                 jsonb_build_object('qty', p_qty, 'price', v_price));
    insert into public.inventory_items as i (player_id, item, qty)
    values (v_uid, p_item, p_qty)
    on conflict (player_id, item) do update set qty = i.qty + excluded.qty
    returning i.qty into v_held;
  else
    update public.inventory_items i set qty = i.qty - p_qty
     where i.player_id = v_uid and i.item = p_item and i.qty >= p_qty
     returning i.qty into v_held;
    if not found then
      raise exception 'insufficient_stock';
    end if;
    v_cash := public._apply_cash(v_uid, v_total, 'market_sell', p_item,
                                 jsonb_build_object('qty', p_qty, 'price', v_price));
  end if;
  return jsonb_build_object('cash', v_cash, 'qtyHeld', v_held, 'price', v_price, 'total', v_total);
end $$;

-- ---------- Politik ----------

create function public.vote(p_election_id uuid, p_candidate_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._uid();
  v_el  public.elections%rowtype;
begin
  if p_election_id is null or p_candidate_id is null then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'vote', 20, 60);
  select * into v_el from public.elections e where e.id = p_election_id;
  if not found then
    raise exception 'election_unknown';
  end if;
  if now() < v_el.starts_at or now() >= v_el.ends_at then
    raise exception 'election_closed';
  end if;
  if not exists (select 1 from public.candidates c where c.id = p_candidate_id and c.election_id = p_election_id) then
    raise exception 'candidate_unknown';
  end if;
  begin
    insert into public.votes (election_id, voter_id, candidate_id)
    values (p_election_id, v_uid, p_candidate_id);
  exception when unique_violation then
    raise exception 'already_voted';
  end;
end $$;

-- ---------- Laporan dan moderasi ----------

create function public.report_building(p_building_id text, p_reason text, p_detail text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  uuid := public._uid();
  v_id   bigint;
  v_n    int;
begin
  perform public._check_building_id(p_building_id);
  if p_reason is null or p_reason not in ('rumah_pribadi', 'lokasi_sensitif', 'data_salah', 'lainnya') then
    raise exception 'invalid_input';
  end if;
  if p_detail is not null and length(p_detail) > 500 then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'report', 10, 3600);
  if not exists (select 1 from public.geo_index g where g.building_id = p_building_id) then
    raise exception 'building_unknown';
  end if;
  begin
    insert into public.reports (reporter_id, building_id, reason, detail)
    values (v_uid, p_building_id, p_reason, p_detail)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'duplicate_report';
  end;
  -- penyembunyian otomatis sementara bila banyak pelapor berbeda soal privasi
  select count(distinct r.reporter_id) into v_n
    from public.reports r
   where r.building_id = p_building_id and r.status = 'open'
     and r.reason in ('rumah_pribadi', 'lokasi_sensitif');
  if v_n >= public._cfg('auto_hide_reports', 5) then
    insert into public.hidden_buildings (building_id, reason, hidden_by)
    values (p_building_id, 'auto: banyak laporan', null)
    on conflict (building_id) do nothing;
  end if;
  return jsonb_build_object('reportId', v_id);
end $$;

-- Hanya admin. Terima = sembunyikan bangunan; tolak = tutup laporan.
create function public.resolve_report(p_report_id bigint, p_accept boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._uid();
  v_rep public.reports%rowtype;
begin
  if not public._is_admin(v_uid) then
    raise exception 'forbidden';
  end if;
  select * into v_rep from public.reports r where r.id = p_report_id for update;
  if not found or v_rep.status <> 'open' then
    raise exception 'report_unknown';
  end if;
  if p_accept then
    insert into public.hidden_buildings (building_id, reason, hidden_by)
    values (v_rep.building_id, v_rep.reason, v_uid)
    on conflict (building_id) do update set hidden_by = excluded.hidden_by, reason = excluded.reason;
    update public.reports set status = 'accepted', resolved_by = v_uid, resolved_at = now()
     where building_id = v_rep.building_id and status = 'open';
  else
    update public.reports set status = 'rejected', resolved_by = v_uid, resolved_at = now()
     where id = p_report_id;
  end if;
end $$;

create function public.unhide_building(p_building_id text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := public._uid();
begin
  if not public._is_admin(v_uid) then
    raise exception 'forbidden';
  end if;
  perform public._check_building_id(p_building_id);
  delete from public.hidden_buildings where building_id = p_building_id;
end $$;
