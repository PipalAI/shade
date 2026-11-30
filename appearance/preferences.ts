import { derived, writable } from 'svelte/store';
import { appearance } from '../../../lib/appearance';

export const fonts = {
  jetbrains: 'JetBrains Mono',
  fira: 'Fira Code',
  system: 'System'
};
export const accents = ['theme', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const;
export const sizes = ['compact', 'comfortable'] as const;
export const toolbarColors = ['background', 'accent'] as const;

export interface Preferences {
  font: keyof typeof fonts;
  accent: typeof accents[number];
  size: typeof sizes[number];
  toolbar: typeof toolbarColors[number];
  home: 'on' | 'off';
}
const key = 'pipal.shade.appearance';
const defaults: Preferences = { font: 'jetbrains', accent: 'theme', size: 'comfortable', toolbar: 'background', home: 'on' };
const choices = { font: Object.keys(fonts), accent: accents, size: sizes, toolbar: toolbarColors, home: ['on', 'off'] };

function read(): Preferences {
  const valid = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    for (const field of Object.keys(defaults) as (keyof Preferences)[]) {
      if ((choices[field] as readonly string[]).includes(saved?.[field])) {
        Object.assign(valid, { [field]: saved[field] });
      }
    }
  } catch { /* Defaults also work with storage disabled. */ }
  return valid;
}

export const preferences = writable<Preferences>(read());

export function setPreference<K extends keyof Preferences>(field: K, value: Preferences[K]) {
  preferences.update(current => {
    const next = { ...current, [field]: value };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* This tab keeps the choice. */ }
    return next;
  });
}

const catalog = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="pipal-theme"]'));
// Older hosts published palette IDs without identifying the contributing extension.
const hasOwners = catalog.some(tag => tag.dataset.extension !== undefined);
export const shadePalettes = catalog.filter(tag => hasOwners ? tag.dataset.extension === 'shade' : tag.content.startsWith('shade-'));

function usesShadePalette({ scheme, lightTheme, darkTheme }: { scheme: string; lightTheme: string; darkTheme: string }) {
  const id = scheme === 'dark' ? darkTheme : lightTheme;
  return shadePalettes.some(tag => tag.content === id && tag.dataset.scheme === scheme);
}

/** Whether the palette in use is one of Shade's. Only those take a Shade accent. */
export const shadePalette = derived(appearance, usesShadePalette);

/** The component stays mounted while its native popover is closed. */
export function mountPreferences() {
  const root = document.documentElement;
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  document.head.prepend(meta);
  const restore = (event: StorageEvent) => {
    if (event.key === key || event.key === null) preferences.set(read());
  };
  const unsubscribe = derived([preferences, appearance], state => state).subscribe(([value, look]) => {
    Object.assign(root.dataset, { shadeFont: value.font, shadeSize: value.size, shadeToolbar: value.toolbar });
    if (usesShadePalette(look)) root.dataset.shadeAccent = value.accent;
    else delete root.dataset.shadeAccent;
    // The host applies a palette before its store emits, so these computed colors are current.
    const property = value.toolbar === 'accent' ? '--pipal-accent' : '--palette-bg';
    meta.content = getComputedStyle(root).getPropertyValue(property).trim();
  });
  window.addEventListener('storage', restore);
  return () => {
    unsubscribe();
    window.removeEventListener('storage', restore);
    for (const field of ['shadeFont', 'shadeAccent', 'shadeSize', 'shadeToolbar']) delete root.dataset[field];
    meta.remove();
  };
}
