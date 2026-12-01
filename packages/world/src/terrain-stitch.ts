/**
 * Stride terkasar medan (lihat TERRAIN_STRIDES di terrain-builder.ts; uji memastikan keduanya sama).
 * Harus membagi `res - 1` agar vertex terkasar selalu jatuh tepat di sudut chunk.
 */
export const COARSEST_TERRAIN_STRIDE = 4;

/**
 * Jahit tepi grid tinggi supaya profil tepi identik di semua LOD (stride 1, 2, 4) dan di kedua sisi batas chunk.
 *
 * Sampel tepi yang bukan kelipatan `coarse` diganti interpolasi linear antara dua sampel kelipatan `coarse`
 * terdekat sepanjang tepi yang sama. Hasilnya, polyline tepi mesh stride 1 dan stride 2 persis berimpit dengan
 * polyline tepi mesh stride 4, sehingga tidak ada celah (T-junction) antara chunk berbeda LOD. Dua chunk
 * bertetangga menghitung tepi bersama dari sampel mentah yang sama, jadi hasilnya identik bit-demi-bit.
 *
 * Sampel interior dan keempat sudut tidak berubah. Mengembalikan salinan; masukan tidak diubah.
 * Dipakai bersama oleh pembangun mesh (build-chunk.ts) dan `WorldService` agar tampilan dan fisika kendaraan
 * memakai tinggi yang sama.
 */
export function stitchEdgeHeights(
  heights: Float32Array,
  res: number,
  coarse: number = COARSEST_TERRAIN_STRIDE,
): Float32Array {
  const out = Float32Array.from(heights);
  const last = res - 1;
  if (coarse <= 1 || last % coarse !== 0) return out;
  const edge = (at: (k: number) => number): void => {
    for (let k = 1; k < last; k++) {
      if (k % coarse === 0) continue;
      const a = k - (k % coarse);
      const t = (k - a) / coarse;
      const ha = heights[at(a)] as number;
      const hb = heights[at(a + coarse)] as number;
      out[at(k)] = ha * (1 - t) + hb * t;
    }
  };
  edge((k) => k); // selatan (baris 0)
  edge((k) => last * res + k); // utara (baris terakhir)
  edge((k) => k * res); // barat (kolom 0)
  edge((k) => k * res + last); // timur (kolom terakhir)
  return out;
}
