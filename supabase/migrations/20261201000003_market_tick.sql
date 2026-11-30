-- Tick harga pasar/saham dihitung server (A5).
--
-- Algoritma per item pada tiap tick (satu tick = satu hari game = 60 menit nyata,
-- sesuai GAME_DAY_REAL_MINUTES; jadwal cron di bawah menjalankannya tiap jam):
--
--   z      = jumlah 12 bilangan acak seragam - 6          (aproksimasi N(0,1))
--   r      = reversion * (base - prev) / base + volatility * z
--   r      = clamp(r, -step_cap, +step_cap)               (jalan acak terbatas; step_cap = market_step_cap_pct %)
--   event  = dengan peluang market_event_chance_pct %, satu event dipilih berbobot (market_events);
--            item yang cocok mendapat shock acak seragam di [shock_min, shock_max]
--   price  = clamp(round(prev * (1 + r + shock)), min_price, max_price)
--
-- Harga selalu berada dalam [min_price, max_price] per item. Riwayat disimpan 30 hari.
-- p_seed (opsional, -1..1) membuat hasil dapat diulang untuk uji.

create function public.market_tick(p_at timestamptz default now(), p_seed double precision default null)
returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_cap       numeric := public._cfg('market_step_cap_pct', 15)::numeric / 100;
  v_chance    double precision := public._cfg('market_event_chance_pct', 10)::double precision / 100;
  v_event     public.market_events%rowtype;
  v_has_event boolean := false;
  v_item      public.market_items%rowtype;
  v_prev      bigint;
  v_z         double precision;
  v_r         numeric;
  v_shock     numeric;
  v_new       bigint;
  v_label     text;
  v_n         int := 0;
begin
  if p_seed is not null then
    perform setseed(p_seed);
  end if;

  if random() < v_chance then
    -- pengambilan sampel berbobot: kunci eksponensial -ln(u)/w terkecil menang
    select * into v_event from public.market_events e order by -ln(1 - random()) / e.weight limit 1;
    v_has_event := found;
  end if;

  for v_item in select * from public.market_items order by item loop
    select mp.price into v_prev from public.market_prices mp
     where mp.item = v_item.item order by mp.tick_at desc limit 1;
    v_prev := coalesce(v_prev, v_item.base_price);

    select sum(random()) - 6 into v_z from generate_series(1, 12);
    v_r := v_item.reversion * (v_item.base_price - v_prev)::numeric / v_item.base_price
           + v_item.volatility * v_z::numeric;
    v_r := greatest(-v_cap, least(v_cap, v_r));

    v_shock := 0;
    v_label := null;
    if v_has_event and v_event.applies_to in (v_item.kind, 'semua') then
      v_shock := v_event.shock_min + (random()::numeric * (v_event.shock_max - v_event.shock_min));
      v_label := v_event.label;
    end if;

    v_new := greatest(v_item.min_price, least(v_item.max_price, round(v_prev * (1 + v_r + v_shock))::bigint));

    insert into public.market_prices (item, tick_at, price, event_label)
    values (v_item.item, p_at, v_new, v_label)
    on conflict (item, tick_at) do nothing;
    v_n := v_n + 1;
  end loop;

  delete from public.market_prices where tick_at < p_at - interval '30 days';
  return v_n;
end $$;

-- Jadwal: tiap jam. Bila pg_cron tidak tersedia, jadwalkan market_tick() dengan cara lain
-- (Supabase Scheduled Function / cron eksternal) dan lihat docs/modules/backend.md.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('market-tick', '0 * * * *', 'select public.market_tick()');
    perform cron.schedule('npc-cache-purge', '15 3 * * *',
      'delete from public.npc_cache where created_at < now() - interval ''7 days''');
    perform cron.schedule('rate-limit-purge', '30 3 * * *',
      'delete from public.rate_limits where window_start < now() - interval ''1 day''');
  else
    raise notice 'pg_cron tidak tersedia: jadwalkan public.market_tick() secara manual';
  end if;
exception when others then
  raise notice 'pg_cron gagal dikonfigurasi (%): jadwalkan public.market_tick() secara manual', sqlerrm;
end $$;
