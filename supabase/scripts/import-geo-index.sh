#!/usr/bin/env bash
# Impor geo_index dari CSV (keluaran search-index A2 atau sampel).
# Pemakaian: DATABASE_URL=postgresql://... bash import-geo-index.sh berkas.csv
#
# Kolom CSV (header wajib, urutan bebas):
#   name,address,kind,building_id,lat,lng[,area_m2,region]
# area_m2 dan region opsional tetapi dipakai untuk harga properti; region huruf kecil
# harus cocok dengan region_price_index (bila tidak, dipakai 'default').
# Impor idempoten: baris dengan building_id yang sama diperbarui.
# Baris tanpa building_id (POI) dimasukkan apa adanya; jalankan sekali per berkas
# atau kosongkan lebih dulu agar tidak terduplikasi.
set -euo pipefail

if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "Pemakaian: DATABASE_URL=... $0 berkas.csv" >&2
  exit 2
fi
: "${DATABASE_URL:?DATABASE_URL belum diset}"
command -v psql >/dev/null || { echo "psql tidak ditemukan" >&2; exit 2; }

HEADER="$(head -n 1 "$1" | tr -d '\r')"
for col in name address kind building_id lat lng; do
  [[ ",$HEADER," == *",$col,"* ]] || { echo "Kolom wajib hilang: $col" >&2; exit 2; }
done

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<SQL
begin;
create temp table stg (
  name text, address text, kind text, building_id text,
  lat double precision, lng double precision, area_m2 real, region text
) on commit drop;
\copy stg ($HEADER) from '$1' with (format csv, header true)

-- Hapus baris tak valid sebelum masuk (koordinat di luar rentang, ID bangunan tidak aman).
delete from stg where lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180
   or (building_id is not null and building_id !~ '^[A-Za-z0-9_:.-]{1,64}\$');

insert into public.geo_index (name, address, kind, building_id, lat, lng, area_m2, region)
select coalesce(name, ''), coalesce(address, ''), coalesce(nullif(kind, ''), 'lainnya'),
       nullif(building_id, ''), lat, lng, area_m2, lower(nullif(region, ''))
  from stg
on conflict (building_id) do update set
  name = excluded.name, address = excluded.address, kind = excluded.kind,
  lat = excluded.lat, lng = excluded.lng,
  area_m2 = coalesce(excluded.area_m2, public.geo_index.area_m2),
  region = coalesce(excluded.region, public.geo_index.region);

select count(*) as total_geo_index from public.geo_index;
commit;
SQL
