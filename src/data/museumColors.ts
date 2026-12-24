import type { MuseumRole } from './types';

/**
 * Global, ID-bound museum identity colors.
 *
 * Rules:
 * - Keys are museum IDs from 博物馆基础信息.json (B01–B18), never names or ranks.
 * - All provincial museums use the unified deep teal #2F6F66; all special
 *   museums use the unified terracotta #C8734A.
 * - No page may derive or reassign a museum color from sorting, year, province
 *   filtering, search results or array position.
 */
export const MUSEUM_COLOR_MAP: Record<string, string> = {
  // 省级综合馆统一深青绿；特色专题馆统一陶土橙（仍以博物馆 ID 为键固定绑定）
  B01: '#2F6F66',
  B02: '#C8734A',
  B03: '#2F6F66',
  B04: '#C8734A',
  B05: '#2F6F66',
  B06: '#C8734A',
  B07: '#2F6F66',
  B08: '#C8734A',
  B09: '#2F6F66',
  B10: '#C8734A',
  B11: '#2F6F66',
  B12: '#C8734A',
  B13: '#2F6F66',
  B14: '#C8734A',
  B15: '#2F6F66',
  B16: '#C8734A',
  B17: '#2F6F66',
  B18: '#C8734A',
};

export const MUSEUM_ROLE_BY_ID: Record<string, MuseumRole> = {
  B01: 'provincial',
  B02: 'special',
  B03: 'provincial',
  B04: 'special',
  B05: 'provincial',
  B06: 'special',
  B07: 'provincial',
  B08: 'special',
  B09: 'provincial',
  B10: 'special',
  B11: 'provincial',
  B12: 'special',
  B13: 'provincial',
  B14: 'special',
  B15: 'provincial',
  B16: 'special',
  B17: 'provincial',
  B18: 'special',
};

export const MUSEUM_COLOR_FALLBACK = '#4F5955';
export const MUSEUM_SELECTED_GOLD = '#D9A441';
const PAPER_REFERENCE = '#F5EFE3';
const DARK_REFERENCE = '#14211D';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((char) => char + char)
          .join('')
      : clean;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function rgbToHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function mixHex(a: string, b: string, amount: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([
    ca[0] + (cb[0] - ca[0]) * amount,
    ca[1] + (cb[1] - ca[1]) * amount,
    ca[2] + (cb[2] - ca[2]) * amount,
  ]);
}

function luminance(hex: string): number {
  const channels = hexToRgb(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

function ensureInk(hex: string): string {
  for (let step = 0; step <= 20; step += 1) {
    const candidate = mixHex(hex, DARK_REFERENCE, step * 0.04);
    if (
      contrastRatio(candidate, PAPER_REFERENCE) >= 4.6 &&
      contrastRatio(candidate, '#FFFFFF') >= 4.6
    ) {
      return candidate;
    }
  }
  return DARK_REFERENCE;
}

const derivedCache = new Map<
  string,
  { base: string; hover: string; ink: string; soft: string; onColor: string }
>();

function derived(id: string) {
  const existing = derivedCache.get(id);
  if (existing) return existing;
  const base = getMuseumColor(id);
  const hover = base;
  const ink = ensureInk(base);
  const soft = `rgba(${hexToRgb(base).join(', ')}, 0.14)`;
  const onColor =
    contrastRatio('#FFFFFF', base) >= 4.5 ? '#FFFFFF' : DARK_REFERENCE;
  const value = { base, hover, ink, soft, onColor };
  derivedCache.set(id, value);
  return value;
}

/** Base identity color, keyed strictly by museum ID. */
export function getMuseumColor(id: string): string {
  return MUSEUM_COLOR_MAP[id] ?? MUSEUM_COLOR_FALLBACK;
}

/** Hover state: same museum hue brightened by about 12%. */
export function getMuseumHoverColor(id: string): string {
  return derived(id).hover;
}

/** Accessible ink variant for museum-colored text on paper/white. */
export function getMuseumInkColor(id: string): string {
  return derived(id).ink;
}

/** Transparent wash for museum-specific row/card highlights. */
export function getMuseumSoftColor(id: string): string {
  return derived(id).soft;
}

/** Text color to place directly on top of the base museum color. */
export function getMuseumOnColor(id: string): string {
  return derived(id).onColor;
}

export function getMuseumColorMeta(id: string) {
  return derived(id);
}
