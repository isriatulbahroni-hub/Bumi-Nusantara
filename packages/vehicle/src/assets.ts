/**
 * URL berkas GLB yang dibundel Vite (dev dan build). Spec tetap memakai jalur logis `/models/...`
 * supaya datanya tidak terikat ke bundler; `resolveModelUrl` menerjemahkannya.
 */
const BUNDLED: Record<string, string> = {
  '/models/mobil-bugatti-chiron.glb': new URL('../../../assets/models/mobil-bugatti-chiron.glb', import.meta.url).href,
};

export function resolveModelUrl(url: string): string {
  return BUNDLED[url] ?? url;
}
