import type { ModuleDescriptor, ModuleKind, QualityPreset } from '@bumi/core';
import { PRESETS, PRESET_LABEL } from './quality';

export type ModuleStatus = 'menunggu' | 'memuat' | ModuleKind | 'gagal';

const STATUS_TEXT: Record<ModuleStatus, string> = {
  menunggu: 'menunggu',
  memuat: 'memuat…',
  mock: 'mock',
  real: 'asli',
  gagal: 'gagal',
};

export interface LoadingScreen {
  setStatus(id: string, status: ModuleStatus): void;
  showError(message: string): void;
  /** Tampilkan tombol mulai; mengembalikan janji yang selesai saat pemain menekannya. */
  ready(): Promise<void>;
  hide(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function createLoadingScreen(
  root: HTMLElement,
  modules: readonly ModuleDescriptor[],
  quality: QualityPreset,
  onQuality: (q: QualityPreset) => void,
): LoadingScreen {
  root.replaceChildren();
  root.className = 'loading';

  const panel = el('div', 'panel');
  const sub = el('p', 'sub', 'Memuat modul…');
  panel.append(el('h1', undefined, 'Bumi Nusantara'), sub);

  const list = el('ul', 'modules');
  const rows = new Map<string, HTMLElement>();
  for (const m of modules) {
    const li = el('li');
    li.dataset.module = m.id;
    const badge = el('span', 'badge', STATUS_TEXT.menunggu);
    badge.dataset.status = 'menunggu';
    li.append(el('span', 'name', m.label), badge);
    list.append(li);
    rows.set(m.id, badge);
  }
  panel.append(list);

  const picker = el('div', 'quality');
  picker.append(el('span', undefined, 'Kualitas grafis'));
  const buttons = new Map<QualityPreset, HTMLButtonElement>();
  for (const p of PRESETS) {
    const b = el('button', undefined, PRESET_LABEL[p]);
    b.type = 'button';
    b.dataset.quality = p;
    b.setAttribute('aria-pressed', String(p === quality));
    b.addEventListener('click', () => {
      for (const [k, btn] of buttons) btn.setAttribute('aria-pressed', String(k === p));
      onQuality(p);
    });
    buttons.set(p, b);
    picker.append(b);
  }
  panel.append(picker);

  const message = el('p', 'message');
  message.hidden = true;
  panel.append(message);

  const start = el('button', 'start', 'Mulai');
  start.type = 'button';
  start.hidden = true;
  panel.append(start);

  root.append(panel);

  return {
    setStatus(id, status) {
      const badge = rows.get(id);
      if (!badge) return;
      badge.textContent = STATUS_TEXT[status];
      badge.dataset.status = status;
    },
    showError(text) {
      message.textContent = text;
      message.hidden = false;
    },
    ready() {
      root.dataset.ready = 'true';
      sub.textContent = 'Semua modul siap.';
      start.hidden = false;
      return new Promise((resolve) => start.addEventListener('click', () => resolve(), { once: true }));
    },
    hide() {
      root.hidden = true;
    },
  };
}
