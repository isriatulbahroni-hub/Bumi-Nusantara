import { QUALITY_BUDGETS, type QualityPreset } from '@bumi/core';

const KEY = 'bumi.quality';
export const PRESETS: readonly QualityPreset[] = ['low', 'medium', 'high'];
export const PRESET_LABEL: Record<QualityPreset, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
};

const isPreset = (v: unknown): v is QualityPreset =>
  typeof v === 'string' && (PRESETS as readonly string[]).includes(v);

/** Tebakan awal: layar sentuh -> Rendah, selain itu Sedang. Pilihan pemain disimpan. */
export function loadQuality(): QualityPreset {
  try {
    const saved = localStorage.getItem(KEY);
    if (isPreset(saved)) return saved;
  } catch {
    // Penyimpanan diblokir; pakai tebakan.
  }
  return matchMedia('(pointer: coarse)').matches ? 'low' : 'medium';
}

export function saveQuality(q: QualityPreset): void {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    // Abaikan.
  }
}

export function pixelRatioFor(q: QualityPreset): number {
  const cap = q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
  return Math.min(window.devicePixelRatio || 1, cap);
}

export const viewDistanceChunks = (q: QualityPreset): number => QUALITY_BUDGETS[q].viewChunks;
