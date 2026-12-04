/**
 * 專案／階段的資料色：統一壓成低彩度、偏冷的「霧面」色，
 * 讓圓點、甘特條、月曆色塊看起來沉穩，不像彩虹糖。
 * 封頂而非乘法 → 套兩次結果相同（存回 DB 也不會越來越灰）。
 */
const MAX_SAT = 0.15;
const MIN_L = 0.44;
const MAX_L = 0.6;

function hexToRgb(hex) {
  let h = String(hex).trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToHex([h, s, l]) {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function muteColor(color) {
  if (typeof color !== 'string' || !color.startsWith('#')) return color;
  const rgb = hexToRgb(color);
  if (!rgb) return color;
  const [h, s, l] = rgbToHsl(rgb);
  if (s <= MAX_SAT && l >= MIN_L && l <= MAX_L) return color;
  return hslToHex([h, Math.min(s, MAX_SAT), Math.min(MAX_L, Math.max(MIN_L, l))]);
}

const COLOR_KEY = /(^|_)colou?r$/i;

/** 把 API 回傳裡所有 *color 欄位轉成霧面色（就地、遞迴）。 */
export function muteColorsDeep(value, depth = 0) {
  if (depth > 6 || value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    for (const v of value) muteColorsDeep(v, depth + 1);
    return value;
  }
  for (const k of Object.keys(value)) {
    const v = value[k];
    if (typeof v === 'string' && COLOR_KEY.test(k)) value[k] = muteColor(v);
    else if (v && typeof v === 'object') muteColorsDeep(v, depth + 1);
  }
  return value;
}
