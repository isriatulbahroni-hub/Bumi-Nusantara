/** Kode galat server (raise exception '<kode>') ditambah dua kode sisi klien. */
export type ApiErrorCode =
  | 'already_claimed'
  | 'already_owned'
  | 'already_rented'
  | 'already_voted'
  | 'already_yours'
  | 'building_hidden'
  | 'building_unknown'
  | 'candidate_unknown'
  | 'duplicate_report'
  | 'education_done'
  | 'education_order'
  | 'education_required'
  | 'education_unknown'
  | 'election_closed'
  | 'election_unknown'
  | 'forbidden'
  | 'garage_full'
  | 'insufficient_funds'
  | 'insufficient_stock'
  | 'invalid_amount'
  | 'invalid_input'
  | 'invalid_recipient'
  | 'item_unknown'
  | 'job_unknown'
  | 'name_not_allowed'
  | 'not_authenticated'
  | 'not_listed'
  | 'not_owner'
  | 'own_property'
  | 'price_unavailable'
  | 'profile_missing'
  | 'rate_limited'
  | 'recipient_not_found'
  | 'report_unknown'
  | 'shift_cooldown'
  | 'vehicle_unknown'
  | 'wallet_missing'
  | 'network'
  | 'bad_response'
  | 'unknown';

export const API_ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  already_claimed: 'Hadiah harian sudah diambil',
  already_owned: 'Bangunan sudah dimiliki pemain lain',
  already_rented: 'Bangunan sedang disewa',
  already_voted: 'Kamu sudah memberikan suara',
  already_yours: 'Bangunan ini sudah milikmu',
  building_hidden: 'Bangunan ini disembunyikan',
  building_unknown: 'Bangunan tidak ditemukan',
  candidate_unknown: 'Kandidat tidak ditemukan',
  duplicate_report: 'Kamu sudah melaporkan bangunan ini',
  education_done: 'Pendidikan ini sudah kamu selesaikan',
  education_order: 'Selesaikan jenjang sebelumnya dulu',
  education_required: 'Pendidikanmu belum memenuhi syarat pekerjaan ini',
  education_unknown: 'Pendidikan tidak ditemukan',
  election_closed: 'Pemilihan sudah ditutup',
  election_unknown: 'Pemilihan tidak ditemukan',
  forbidden: 'Kamu tidak punya izin untuk tindakan ini',
  garage_full: 'Garasi penuh',
  insufficient_funds: 'Saldo tidak cukup',
  insufficient_stock: 'Stok barang tidak cukup',
  invalid_amount: 'Jumlah tidak valid',
  invalid_input: 'Masukan tidak valid',
  invalid_recipient: 'Penerima tidak valid',
  item_unknown: 'Barang tidak ditemukan',
  job_unknown: 'Pekerjaan tidak ditemukan',
  name_not_allowed: 'Nama tidak diizinkan',
  not_authenticated: 'Silakan masuk terlebih dahulu',
  not_listed: 'Bangunan tidak sedang ditawarkan',
  not_owner: 'Kamu bukan pemilik bangunan ini',
  own_property: 'Tidak bisa menyewa bangunanmu sendiri',
  price_unavailable: 'Harga belum tersedia',
  profile_missing: 'Profil pemain tidak ditemukan',
  rate_limited: 'Terlalu sering, coba lagi sebentar',
  recipient_not_found: 'Penerima tidak ditemukan',
  report_unknown: 'Laporan tidak ditemukan',
  shift_cooldown: 'Shift berikutnya belum bisa diambil, tunggu dulu',
  vehicle_unknown: 'Kendaraan tidak ditemukan',
  wallet_missing: 'Dompet tidak ditemukan',
  network: 'Tidak bisa terhubung ke server',
  bad_response: 'Respons server tidak dikenali',
  unknown: 'Terjadi kesalahan tak terduga',
};

export interface ApiFailure {
  code: ApiErrorCode;
  message: string;
}

export interface RawError {
  message?: string;
  code?: string;
}

const KNOWN = new Set<string>(Object.keys(API_ERROR_MESSAGES));

function failure(code: ApiErrorCode): ApiFailure {
  return { code, message: API_ERROR_MESSAGES[code] };
}

/** Ubah galat Supabase/PostgREST (atau lemparan jaringan) menjadi kode bertipe dan pesan Indonesia. */
export function parseApiError(err: RawError | null | undefined): ApiFailure {
  const text = (err?.message ?? '').trim();
  if (KNOWN.has(text)) return failure(text as ApiErrorCode);
  if (/jwt|token|not authenticated|session/i.test(text)) return failure('not_authenticated');
  if (/fetch|network|timeout|failed to connect|offline/i.test(text)) return failure('network');
  return failure('unknown');
}

/** Galat khusus masuk akun. */
export function parseAuthError(err: RawError | null | undefined): ApiFailure {
  const text = (err?.message ?? '').trim();
  if (/invalid login credentials|invalid credentials/i.test(text)) {
    return { code: 'not_authenticated', message: 'Email atau kata sandi salah' };
  }
  if (/email not confirmed/i.test(text)) {
    return { code: 'not_authenticated', message: 'Email belum dikonfirmasi' };
  }
  return parseApiError(err);
}

export { failure as apiFailure };
