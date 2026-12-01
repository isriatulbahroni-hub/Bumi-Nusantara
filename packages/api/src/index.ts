import { MockApiClient } from '@bumi/core';
import type { GameContext, GameModule, IApiClient, ModuleKind } from '@bumi/core';
import { SupabaseApiClient, type SupabaseLike } from './client';

export { SupabaseApiClient, type SupabaseLike } from './client';
export {
  API_ERROR_MESSAGES,
  parseApiError,
  parseAuthError,
  type ApiErrorCode,
  type ApiFailure,
  type RawError,
} from './errors';

/** Status modul untuk layar muat: klien Supabase asli sudah ada (mock dipakai bila tidak ada klien). */
export const API_MODULE_KIND: ModuleKind = 'real';

/**
 * Buat klien API. Dengan klien supabase-js (`createClient(url, anonKey)`) hasilnya klien asli;
 * tanpa itu (mis. VITE_SUPABASE_URL kosong) hasilnya klien offline-mock dari `@bumi/core`.
 */
export function createApiClient(sb?: SupabaseLike | null): IApiClient {
  return sb ? new SupabaseApiClient(sb) : new MockApiClient();
}

export interface ApiModuleOptions {
  /** Klien supabase-js. Bila diisi, modul memasangnya ke `ctx.api` saat init (lihat CC-5). */
  supabase?: SupabaseLike | null;
}

/** Modul API: memasang klien asli ke `ctx.api` bila ada klien Supabase; selain itu tidak mengubah apa pun. */
export function createApiModule(options: ApiModuleOptions = {}): GameModule {
  return {
    id: 'api',
    async init(ctx: GameContext): Promise<void> {
      if (options.supabase) ctx.api = createApiClient(options.supabase);
    },
    update(_dt: number): void {},
    dispose(): void {},
  };
}
