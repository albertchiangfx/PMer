import { format, formatDistance, parseISO, isValid, differenceInDays, addDays } from 'date-fns';

export function fmt(date, pattern = 'yyyy/MM/dd') {
  if (!date) return '—';
  const d = typeof date === 'string' ? parseISO(date) : date;
  return isValid(d) ? format(d, pattern) : '—';
}

export function fmtRelative(date) {
  if (!date) return '—';
  const d = typeof date === 'string' ? parseISO(date) : date;
  return isValid(d) ? formatDistance(d, new Date(), { addSuffix: true }) : '—';
}

export function fmtCurrency(amount, currency = 'TWD') {
  if (amount == null) return '—';
  const locale = currency === 'TWD' ? 'zh-TW' : 'en-US';
  // 整數金額不顯示 .00，數字比較好讀
  const whole = Number.isInteger(Number(amount));
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
  }).format(amount);
}

export function daysBetween(start, end) {
  if (!start || !end) return 0;
  return Math.max(
    0,
    differenceInDays(
      typeof end === 'string' ? parseISO(end) : end,
      typeof start === 'string' ? parseISO(start) : start
    ) + 1
  );
}

export function toISO(date) {
  if (!date) return null;
  const d = typeof date === 'string' ? parseISO(date) : date;
  return isValid(d) ? format(d, 'yyyy-MM-dd') : null;
}

export function addDaysISO(dateStr, n) {
  return toISO(addDays(parseISO(dateStr), n));
}

/** 狀態色只分五種語意：中性／進行（強調色）／完成／注意／問題。全部是字加淡底。 */
const TONE_NEUTRAL = { bg: 'bg-[var(--paper-2)]', text: 'text-[var(--ink-soft)]', dot: 'bg-[var(--faint)]' };
const TONE_ACTIVE = { bg: 'bg-[var(--accent-soft)]', text: 'text-[var(--accent-ink)]', dot: 'bg-[var(--accent)]' };
const TONE_OK = { bg: 'bg-[var(--ok-soft)]', text: 'text-[var(--ok)]', dot: 'bg-[var(--ok)]' };
const TONE_WARN = { bg: 'bg-[var(--warn-soft)]', text: 'text-[var(--warn)]', dot: 'bg-[var(--warn)]' };
const TONE_BAD = { bg: 'bg-[var(--bad-soft)]', text: 'text-[var(--bad)]', dot: 'bg-[var(--bad)]' };
export const STATUS_COLORS = {
  planning: TONE_NEUTRAL,
  active: TONE_ACTIVE,
  wrapping: TONE_ACTIVE,
  completed: TONE_OK,
  paused: TONE_WARN,
  cancelled: TONE_NEUTRAL,
  draft: TONE_NEUTRAL,
  sent: TONE_ACTIVE,
  paid: TONE_OK,
  overdue: TONE_BAD,
  signed: TONE_OK,
  expired: TONE_BAD,
  todo: TONE_NEUTRAL,
  'in-progress': TONE_ACTIVE,
  review: TONE_WARN,
  done: TONE_OK,
};

export const TASK_STATUS_LABEL = {
  todo: '待辦',
  'in-progress': '進行中',
  review: '待審',
  done: '完成',
};

export function statusStyle(status) {
  return STATUS_COLORS[status] || STATUS_COLORS.planning;
}

/** Project (and shared) status → zh-TW badge / select label */
export const PROJECT_STATUS_LABEL = {
  planning: '規劃中',
  active: '進行中',
  wrapping: '收尾中',
  completed: '已完成',
  paused: '暫停',
  cancelled: '已取消',
};

export function statusLabel(status) {
  if (status == null || status === '') return '—';
  const key = String(status);
  return PROJECT_STATUS_LABEL[key] || key;
}

/**
 * Align badge label with milestone progress (same rule as public portal).
 * When milestones exist: 100% → 已完成; incomplete → never show 已完成
 * (override project.status=completed to 製作中 / 收尾中 from %).
 * No milestones → trust project.status.
 * @returns {{ statusKey: string, label: string }}
 */
export function resolveProjectDisplayStatus(projectStatus, completed, total) {
  const key = projectStatus == null || projectStatus === '' ? 'planning' : String(projectStatus);
  const fallback = { statusKey: key, label: statusLabel(key) };
  const n = Number(total) || 0;
  if (!n) return fallback;
  const done = Math.min(Math.max(Number(completed) || 0, 0), n);
  if (done >= n) return { statusKey: 'completed', label: '已完成' };
  if (key === 'completed') {
    const pct = Math.round((done / n) * 100);
    if (pct >= 75) return { statusKey: 'wrapping', label: '收尾中' };
    return { statusKey: 'active', label: '製作中' };
  }
  if (key === 'cancelled' || key === 'paused') return fallback;
  return fallback;
}

/** 已結案／取消：不出現在總覽、工作室時程等「進行中」視圖 */
export function isClosedProjectStatus(status) {
  const s = String(status || '').toLowerCase();
  return s === 'completed' || s === 'cancelled' || s === 'done';
}

export function initials(name = '') {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function clx(...args) {
  return args.filter(Boolean).join(' ');
}
