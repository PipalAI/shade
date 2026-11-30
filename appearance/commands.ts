import { get } from 'svelte/store';
import { appearance, applyAppearance } from '../../../lib/appearance';
import { accents, fonts, shadePalettes, setPreference, sizes, toolbarColors } from './preferences';

function action(id: string, label: string, run: () => void) {
  return { command: `/shade-${id}` as const, label, run };
}

const themes = shadePalettes.map(tag => action('theme-' + tag.content.replace(/^shade-/, ''), 'Theme · ' + tag.dataset.label, () => {
  const { scheme, mode: currentMode } = get(appearance);
  const target = tag.dataset.scheme as typeof scheme;
  const mode = scheme === target ? currentMode : target;
  applyAppearance(target === 'dark' ? { darkTheme: tag.content, mode } : { lightTheme: tag.content, mode });
}));

export const appearanceCommands = [
  ...themes,
  ...Object.entries(fonts).map(([key, name]) =>
    action('font-' + key, 'Font · ' + name, () => setPreference('font', key as keyof typeof fonts))),
  ...accents.map(color => action('accent-' + color, 'Shade accent · ' + color, () => setPreference('accent', color))),
  ...sizes.map(size => action('size-' + size, 'Text size · ' + size, () => setPreference('size', size))),
  ...toolbarColors.map(color => action('toolbar-' + color, 'Toolbar color · ' + color, () => setPreference('toolbar', color))),
  ...(['system', 'light', 'dark'] as const).map(mode => action('mode-' + mode, 'Appearance · ' + mode, () => applyAppearance({ mode }))),
  ...(['sharp', 'rounded'] as const).map(corners => action('corners-' + corners, 'Corners · ' + corners, () => applyAppearance({ corners }))),
  action('show-home', 'Home panel · Show', () => setPreference('home', 'on')),
  action('hide-home', 'Home panel · Hide', () => setPreference('home', 'off'))
];
