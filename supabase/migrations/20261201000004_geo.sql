-- Pencarian alamat (A5): geo_search memakai pg_trgm, geo_reverse mengambil bangunan/POI terdekat.
-- Bangunan yang disembunyikan (hidden_buildings) tidak pernah dikembalikan.
-- Nama kolom keluaran sengaja berbeda dari kolom tabel agar tidak bentrok dengan variabel PL/pgSQL.

create function public.geo_search(p_query text, p_limit int default 10)
returns table (
  result_id  bigint,
  label      text,
  latitude   double precision,
  longitude  double precision,
  building_ref text,
  kind_name  text,
  score      real
)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_uid     uuid := public._uid();
  v_q       text := lower(trim(left(coalesce(p_query, ''), 100)));
  v_pattern text;
  v_limit   int  := least(greatest(coalesce(p_limit, 10), 1), 20);
begin
  if length(v_q) < 2 then
    return;
  end if;
  perform public._rate_limit(v_uid, 'geo_search', 60, 60);
  v_pattern := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select g.id,
           coalesce(nullif(trim(g.name || case when g.name <> '' and g.address <> '' then ', ' else '' end || g.address), ''), 'Tanpa nama'),
           g.lat, g.lng, g.building_id, g.kind,
           word_similarity(v_q, g.search_text)::real
      from public.geo_index g
     where (g.search_text like v_pattern or v_q <% g.search_text)
       and not exists (select 1 from public.hidden_buildings h where h.building_id = g.building_id)
     order by word_similarity(v_q, g.search_text) desc, length(g.search_text), g.id
     limit v_limit;
end $$;

create function public.geo_reverse(p_lat double precision, p_lng double precision)
returns table (
  result_id  bigint,
  label      text,
  latitude   double precision,
  longitude  double precision,
  building_ref text,
  kind_name  text,
  distance_m double precision
)
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_uid   uuid := public._uid();
  v_dlat  constant double precision := 0.002;   -- sekitar 220 m
  v_dlng  double precision;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_input';
  end if;
  perform public._rate_limit(v_uid, 'geo_reverse', 120, 60);
  v_dlng := v_dlat / greatest(cos(radians(p_lat)), 0.01);
  return query
    select g.id,
           coalesce(nullif(trim(g.name || case when g.name <> '' and g.address <> '' then ', ' else '' end || g.address), ''), 'Tanpa nama'),
           g.lat, g.lng, g.building_id, g.kind,
           sqrt(power((g.lat - p_lat) * 111320.0, 2)
              + power((g.lng - p_lng) * 111320.0 * cos(radians(p_lat)), 2))
      from public.geo_index g
     where g.lat between p_lat - v_dlat and p_lat + v_dlat
       and g.lng between p_lng - v_dlng and p_lng + v_dlng
       and not exists (select 1 from public.hidden_buildings h where h.building_id = g.building_id)
     order by 7, g.id
     limit 1;
end $$;
