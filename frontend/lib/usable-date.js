import { isValid, parseISO } from 'date-fns';

/** 工作室時程只畫這段年份。1970 是空日期被當成元年，不能拿來排階段。 */
export const USABLE_YEAR_MIN = 1990;
export const USABLE_YEAR_MAX = 2100;

/** 單張時間軸最多畫這麼多天。再遠的日期略過，避免整頁卡死。 */
export const MAX_TIMELINE_DAYS = 800;

export function asUsableDate(value) {
  if (value == null || value === '') return null;
  const date = value instanceof Date ? value : parseISO(String(value).slice(0, 10));
  if (!isValid(date)) return null;
  const year = date.getFullYear();
  if (year < USABLE_YEAR_MIN || year > USABLE_YEAR_MAX) return null;
  return date;
}

export function usableYmd(value) {
  const date = asUsableDate(value);
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function cloneUsableDate(value) {
  const date = asUsableDate(value);
  return date ? new Date(date.getTime()) : null;
}
