-- RLS dan hak akses (A5). Dijalankan terakhir agar semua tabel dan fungsi sudah ada.
--
-- Aturan:
--  * Semua tabel public: RLS aktif.
--  * anon dan authenticated kehilangan SEMUA hak pada semua tabel, lalu diberi hak baca
--    seperlunya. Tidak ada hak tulis langsung kecuali players.name.
--  * Uang dan kepemilikan (wallets, transactions, properties, listings, rentals,
--    vehicles_owned, inventory_items, player_jobs, education, votes) hanya berubah lewat RPC.
--  * Semua fungsi public: EXECUTE dicabut dari PUBLIC/anon/authenticated, lalu diberikan
--    ke authenticated hanya untuk RPC yang memang untuk klien.

-- ---------- RLS aktif di semua tabel ----------
do $$
declare
  t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    execute format('revoke all on table public.%I from public, anon, authenticated', t.relname);
  end loop;
end $$;

-- Tabel baru di masa depan: tidak otomatis terbuka.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- ---------- Data milik sendiri (baca saja) ----------
grant select on public.players, public.wallets, public.transactions, public.vehicles_owned,
                public.inventory_items, public.player_jobs, public.education, public.properties,
                public.reports, public.businesses to authenticated;

create policy players_select_own on public.players for select to authenticated using (id = auth.uid());
create policy wallets_select_own on public.wallets for select to authenticated using (player_id = auth.uid());
create policy transactions_select_own on public.transactions for select to authenticated using (player_id = auth.uid());
create policy vehicles_select_own on public.vehicles_owned for select to authenticated using (owner_id = auth.uid());
create policy inventory_select_own on public.inventory_items for select to authenticated using (player_id = auth.uid());
create policy player_jobs_select_own on public.player_jobs for select to authenticated using (player_id = auth.uid());
create policy education_select_own on public.education for select to authenticated using (player_id = auth.uid());
create policy properties_select_own on public.properties for select to authenticated using (owner_id = auth.uid());
create policy reports_select_own on public.reports for select to authenticated using (reporter_id = auth.uid());
create policy businesses_select_own on public.businesses for select to authenticated using (owner_id = auth.uid());

-- Satu-satunya tulis langsung: nama sendiri (dijaga trigger players_name_guard dan CHECK format).
grant update (name) on public.players to authenticated;
create policy players_update_own_name on public.players for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Penyewa dan pemilik boleh melihat sewa mereka; karyawan melihat pekerjaannya.
grant select on public.rentals, public.employees to authenticated;
create policy rentals_select_party on public.rentals for select to authenticated
  using (tenant_id = auth.uid() or owner_id = auth.uid());
create policy employees_select_party on public.employees for select to authenticated
  using (player_id = auth.uid()
         or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

-- ---------- Data publik (baca saja untuk pemain login) ----------
grant select on public.listings, public.hidden_buildings, public.jobs_catalog, public.education_catalog,
                public.vehicle_catalog, public.fuel_prices, public.region_price_index, public.missions,
                public.market_items, public.market_prices, public.parties, public.elections,
                public.candidates to authenticated;

create policy listings_select_all on public.listings for select to authenticated using (true);
create policy hidden_select_all on public.hidden_buildings for select to authenticated using (true);
create policy jobs_select_all on public.jobs_catalog for select to authenticated using (true);
create policy education_cat_select_all on public.education_catalog for select to authenticated using (true);
create policy vehicle_cat_select_all on public.vehicle_catalog for select to authenticated using (true);
create policy fuel_select_all on public.fuel_prices for select to authenticated using (true);
create policy region_select_all on public.region_price_index for select to authenticated using (true);
create policy missions_select_all on public.missions for select to authenticated using (true);
create policy market_items_select_all on public.market_items for select to authenticated using (true);
create policy market_prices_select_all on public.market_prices for select to authenticated using (true);
create policy parties_select_all on public.parties for select to authenticated using (true);
create policy elections_select_all on public.elections for select to authenticated using (true);
create policy candidates_select_all on public.candidates for select to authenticated using (true);

-- Tanpa kebijakan (ditolak untuk klien, hanya service role): game_config, moderation_terms,
-- rate_limits, npc_personas, npc_cache, market_events, admins, geo_index.
-- geo_index sengaja tertutup: pencarian lewat geo_search/geo_reverse (batas hasil dan laju).

-- ---------- Profil publik minimal (id + nama) ----------
create view public.public_profiles as
  select p.id, p.name from public.players p;
revoke all on public.public_profiles from public, anon, authenticated;
grant select on public.public_profiles to authenticated;

-- ---------- Hak EXECUTE fungsi ----------
do $$
declare
  f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname
             from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname = any (array[
         'get_profile', 'spend', 'transfer', 'claim_daily_reward',
         'get_property_card', 'buy_property', 'list_property', 'cancel_listing', 'rent_property',
         'refuel', 'buy_vehicle', 'work_shift', 'study_education',
         'get_market_prices', 'place_order_market', 'vote',
         'report_building', 'resolve_report', 'unhide_building',
         'geo_search', 'geo_reverse'
       ]) then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
-- Sengaja tidak diberikan ke klien: market_tick, rate_limit_hit, _apply_cash, _rate_limit, _uid, dst.
-- Edge Function memakai service role untuk rate_limit_hit.
