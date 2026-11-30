-- Uji pgTAP backend A5. Jalankan: `supabase test db` (butuh `supabase start`).
-- Seluruh uji berjalan dalam satu transaksi yang di-rollback; data uji tidak tersisa.
begin;
select * from no_plan();

-- ---------- Penolong uji ----------
create function public.t_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- ---------- Fixture (sebagai postgres) ----------
insert into public.game_config (key, value) values ('start_cash', 1000000)
  on conflict (key) do update set value = 1000000;
insert into public.game_config (key, value) values ('shift_cooldown_s', 600)
  on conflict (key) do update set value = 600;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'u1@uji.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'u2@uji.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'u3@uji.test', 'authenticated', 'authenticated');
insert into public.admins (player_id) values ('00000000-0000-0000-0000-0000000000a3');
insert into public.moderation_terms (term) values ('anjing') on conflict do nothing;

insert into public.region_price_index (region, price_per_m2) values ('default', 2000)
  on conflict (region) do update set price_per_m2 = 2000;
insert into public.geo_index (name, address, kind, building_id, lat, lng, area_m2, region) values
  ('Rumah Uji Satu', 'Jalan Uji Satu No. 1', 'house', 'b_test_1', -6.2000, 106.8000, 100, 'default'),
  ('Rumah Uji Dua',  'Jalan Uji Dua No. 2',  'house', 'b_test_2', -6.3000, 106.9000,  50, 'default');

insert into public.jobs_catalog (id, name, min_education, base_wage) values
  ('test_job_low',  'Pekerjaan uji rendah', 0, 100000),
  ('test_job_high', 'Pekerjaan uji tinggi', 2, 500000)
  on conflict (id) do update set min_education = excluded.min_education, base_wage = excluded.base_wage;
insert into public.education_catalog (id, name, level, cost) values ('sma', 'SMA', 1, 1000)
  on conflict (id) do update set level = 1, cost = 1000;
insert into public.vehicle_catalog (spec_id, display_name, price, fuel_capacity_l) values ('test_car', 'Mobil uji', 1000, 40)
  on conflict (spec_id) do update set price = 1000;
insert into public.fuel_prices (fuel_type, price_per_liter) values ('reguler', 10000)
  on conflict (fuel_type) do update set price_per_liter = 10000;
insert into public.market_items (item, kind, base_price, volatility, reversion, min_price, max_price)
  values ('tes_beras', 'barang', 10000, 0.02, 0.1, 5000, 20000)
  on conflict (item) do update set base_price = 10000, min_price = 5000, max_price = 20000;
insert into public.elections (id, level, title, starts_at, ends_at) values
  ('11111111-1111-1111-1111-111111111111', 'rt', 'Pemilu uji', now() - interval '1 day', now() + interval '1 day');
insert into public.candidates (id, election_id, player_id) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-0000000000a3');

-- ---------- Pemain baru ----------
select is((select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a1'),
          1000000::bigint, 'pemain baru mendapat saldo awal');
select is((select count(*)::int from public.transactions where player_id = '00000000-0000-0000-0000-0000000000a1'),
          1, 'saldo awal tercatat di audit');

-- ---------- Sebagai u1: RLS dan hak tulis ----------
select public.t_as('00000000-0000-0000-0000-0000000000a1');

select is((select count(*)::int from public.wallets), 1, 'RLS: hanya melihat dompet sendiri');
select is((select count(*)::int from public.players), 1, 'RLS: hanya melihat profil sendiri');
select throws_ok($$update public.wallets set cash = 99999999$$, '42501', null, 'klien tidak bisa menulis saldo');
select throws_ok($$insert into public.properties (building_id, owner_id, price_paid) values ('b_test_1', '00000000-0000-0000-0000-0000000000a1', 0)$$,
                 '42501', null, 'klien tidak bisa menulis kepemilikan');
select throws_ok($$insert into public.transactions (player_id, kind, amount, balance_after) values ('00000000-0000-0000-0000-0000000000a1', 'x', 1, 1)$$,
                 '42501', null, 'klien tidak bisa menulis audit');
select throws_ok($$select count(*) from public.geo_index$$, '42501', null, 'geo_index tertutup untuk klien');
select throws_ok($$select public.market_tick()$$, '42501', null, 'market_tick tidak dapat dipanggil klien');
select throws_ok($$update public.players set education_level = 9$$, '42501', null, 'klien tidak bisa mengubah pendidikan langsung');
select throws_ok($$update public.players set name = 'anjing123'$$, 'name_not_allowed', 'nama terlarang ditolak');
select lives_ok($$update public.players set name = 'Budi_Uji'$$, 'nama sendiri boleh diubah');

-- ---------- Saldo tidak bisa negatif ----------
select throws_ok($$select public.spend(2000000, 'tes')$$, 'insufficient_funds', 'belanja melebihi saldo ditolak');
select throws_ok($$select public.spend(0, 'tes')$$, 'invalid_amount', 'jumlah nol ditolak');
select throws_ok($$select public.spend(-5, 'tes')$$, 'invalid_amount', 'jumlah negatif ditolak');
select is((select (public.spend(1000, 'tes') ->> 'cash')::bigint), 999000::bigint, 'spend mengurangi saldo');

-- ---------- Properti: satu bangunan satu pemilik ----------
select is((select (public.buy_property('b_test_1') ->> 'ownerId')::uuid),
          '00000000-0000-0000-0000-0000000000a1'::uuid, 'u1 membeli b_test_1');
select is((select cash from public.wallets), 799000::bigint, 'harga = luas x indeks (100 x 2000 = 200.000)');
select throws_ok($$select public.buy_property('b_test_1')$$, 'already_yours', 'tidak bisa membeli milik sendiri lagi');
select throws_ok($$select public.buy_property('tidak ada')$$, 'invalid_input', 'ID bangunan tidak valid ditolak');
select throws_ok($$select public.buy_property('b_tidak_ada')$$, 'building_unknown', 'bangunan tak dikenal ditolak');

select public.t_as('00000000-0000-0000-0000-0000000000a1');
reset role;
select public.t_as('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$select public.buy_property('b_test_1')$$, 'already_owned', 'bangunan yang sudah dimiliki tidak bisa dibeli dua kali');
select is((select cash from public.wallets), 1000000::bigint, 'pembelian gagal tidak mengubah saldo');
select throws_ok($$select public.list_property('b_test_1', 'sale', 1000)$$, 'not_owner', 'bukan pemilik tidak bisa menjual');

-- ---------- Jual beli antar pemain ----------
reset role;
select public.t_as('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$select public.list_property('b_test_1', 'sale', 500000)$$, 'pemilik memasang listing jual');
reset role;
select public.t_as('00000000-0000-0000-0000-0000000000a2');
select is((select (public.buy_property('b_test_1') ->> 'ownerId')::uuid),
          '00000000-0000-0000-0000-0000000000a2'::uuid, 'u2 membeli dari u1 lewat listing');
reset role;
select is((select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a1'), 1299000::bigint, 'penjual menerima uang');
select is((select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a2'), 500000::bigint, 'pembeli membayar harga listing');
select is((select owner_id from public.properties where building_id = 'b_test_1'),
          '00000000-0000-0000-0000-0000000000a2'::uuid, 'kepemilikan pindah');
select is((select count(*)::int from public.listings where building_id = 'b_test_1'), 0, 'listing hilang setelah terjual');

-- ---------- Transfer atomik ----------
select public.t_as('00000000-0000-0000-0000-0000000000a2');
select throws_ok($$select public.transfer('00000000-0000-0000-0000-0000000000a1', 900000)$$, 'insufficient_funds', 'transfer melebihi saldo ditolak');
select throws_ok($$select public.transfer('00000000-0000-0000-0000-0000000000a2', 1000)$$, 'invalid_recipient', 'transfer ke diri sendiri ditolak');
select throws_ok($$select public.transfer('99999999-9999-9999-9999-999999999999', 1000)$$, 'recipient_not_found', 'penerima tidak ada ditolak');
reset role;
select is((select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a1'), 1299000::bigint, 'transfer gagal tidak memindahkan uang');
select public.t_as('00000000-0000-0000-0000-0000000000a2');
select is((select (public.transfer('00000000-0000-0000-0000-0000000000a1', 100000) ->> 'cash')::bigint), 400000::bigint, 'transfer mengurangi saldo pengirim');
reset role;
select is((select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a1'), 1399000::bigint, 'transfer menambah saldo penerima');

-- ---------- Audit selalu cocok dengan saldo ----------
select is((select sum(amount)::bigint from public.transactions where player_id = '00000000-0000-0000-0000-0000000000a1'),
          (select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a1'), 'audit u1 = saldo u1');
select is((select sum(amount)::bigint from public.transactions where player_id = '00000000-0000-0000-0000-0000000000a2'),
          (select cash from public.wallets where player_id = '00000000-0000-0000-0000-0000000000a2'), 'audit u2 = saldo u2');
select throws_ok($$update public.transactions set amount = 0$$, 'transactions_immutable', 'audit tidak bisa diubah');

-- ---------- Kerja, pendidikan, hadiah harian ----------
select public.t_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.work_shift('test_job_high')$$, 'education_required', 'pekerjaan butuh pendidikan');
select is((select (public.work_shift('test_job_low') ->> 'earned')::bigint), 100000::bigint, 'gaji shift dasar');
select throws_ok($$select public.work_shift('test_job_low')$$, 'shift_cooldown', 'shift beruntun ditolak');
select throws_ok($$select public.work_shift('tidak_ada')$$, 'job_unknown', 'pekerjaan tak dikenal ditolak');
select is((select (public.study_education('sma') ->> 'educationLevel')::int), 1, 'belajar menaikkan tingkat pendidikan');
select throws_ok($$select public.study_education('sma')$$, 'education_done', 'pendidikan yang sama tidak bisa dua kali');
select is((select (public.claim_daily_reward() ->> 'streak')::int), 1, 'hadiah harian pertama');
select throws_ok($$select public.claim_daily_reward()$$, 'already_claimed', 'hadiah harian sekali sehari');

-- ---------- Kendaraan dan BBM ----------
select lives_ok($$select public.buy_vehicle('test_car')$$, 'beli kendaraan');
select throws_ok($$select public.buy_vehicle('tidak_ada')$$, 'vehicle_unknown', 'kendaraan tak dikenal ditolak');
select is((select (public.refuel(10, 'reguler') ->> 'cost')::bigint), 100000::bigint, 'biaya BBM = liter x harga tabel');
select throws_ok($$select public.refuel(10, 'avtur')$$, 'invalid_input', 'jenis BBM tak dikenal ditolak');
select throws_ok($$select public.refuel(1000, 'reguler')$$, 'invalid_amount', 'liter berlebihan ditolak');

-- ---------- Pemilu ----------
select lives_ok($$select public.vote('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')$$, 'memilih');
select throws_ok($$select public.vote('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222')$$, 'already_voted', 'satu suara per pemilu');

-- ---------- Pasar ----------
reset role;
select is((select public.market_tick(now() + interval '1 hour', 0.1)) >= 1, true, 'market_tick membuat harga');
select ok((select price between 5000 and 20000 from public.market_prices where item = 'tes_beras' order by tick_at desc limit 1),
          'harga tick tetap dalam batas min/max');
select public.t_as('00000000-0000-0000-0000-0000000000a1');
select is((select (public.place_order_market('tes_beras', 'buy', 10) ->> 'qtyHeld')::bigint), 10::bigint, 'beli barang pasar');
select throws_ok($$select public.place_order_market('tes_beras', 'sell', 11)$$, 'insufficient_stock', 'jual melebihi stok ditolak');
select is((select (public.place_order_market('tes_beras', 'sell', 10) ->> 'qtyHeld')::bigint), 0::bigint, 'jual barang pasar');
select throws_ok($$select public.place_order_market('tidak_ada', 'buy', 1)$$, 'item_unknown', 'barang tak dikenal ditolak');
select ok(jsonb_array_length(public.get_market_prices()) >= 1, 'get_market_prices mengembalikan harga');

-- ---------- Pencarian alamat ----------
select is((select count(*)::int from public.geo_search('jalan uji satu', 5) where building_ref = 'b_test_1'), 1, 'geo_search menemukan alamat');
select is((select building_ref from public.geo_reverse(-6.2000, 106.8000)), 'b_test_1', 'geo_reverse menemukan bangunan terdekat');
select is((select count(*)::int from public.geo_search('x', 5)), 0, 'kueri terlalu pendek tidak mengembalikan hasil');

-- ---------- Laporan dan penyembunyian ----------
reset role;
select public.t_as('00000000-0000-0000-0000-0000000000a2');
select lives_ok($$select public.report_building('b_test_2', 'lokasi_sensitif', 'uji')$$, 'melapor bangunan');
select throws_ok($$select public.report_building('b_test_2', 'lokasi_sensitif')$$, 'duplicate_report', 'laporan terbuka ganda ditolak');
reset role;
create temp table t_report as select id from public.reports where building_id = 'b_test_2';
grant select on t_report to public;

select public.t_as('00000000-0000-0000-0000-0000000000a1');
select throws_ok($$select public.resolve_report((select id from t_report), true)$$, 'forbidden', 'bukan admin tidak bisa memutuskan laporan');
reset role;
select public.t_as('00000000-0000-0000-0000-0000000000a3');
select lives_ok($$select public.resolve_report((select id from t_report), true)$$, 'admin menerima laporan');
reset role;
select public.t_as('00000000-0000-0000-0000-0000000000a1');
select is((select count(*)::int from public.geo_search('jalan uji dua', 5)), 0, 'bangunan tersembunyi tidak muncul di pencarian');
select throws_ok($$select public.buy_property('b_test_2')$$, 'building_hidden', 'bangunan tersembunyi tidak bisa dibeli');

-- ---------- Batas laju ----------
reset role;
select lives_ok($$select public._rate_limit('00000000-0000-0000-0000-0000000000a1', 'uji_rl', 2, 60)$$, 'batas laju: panggilan 1');
select lives_ok($$select public._rate_limit('00000000-0000-0000-0000-0000000000a1', 'uji_rl', 2, 60)$$, 'batas laju: panggilan 2');
select throws_ok($$select public._rate_limit('00000000-0000-0000-0000-0000000000a1', 'uji_rl', 2, 60)$$, 'rate_limited', 'batas laju: panggilan 3 ditolak');
select is(public.rate_limit_hit('00000000-0000-0000-0000-0000000000a1', 'uji_rl', 2, 60), false, 'rate_limit_hit mengembalikan false saat melewati batas');

select * from finish();
rollback;
