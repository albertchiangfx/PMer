/**
 * Shared px ↔ date helpers for Gantt / studio schedule drag.
 * All edit-drag surfaces must use these (see .design/pmer-redesign/DRAG_CONTRACT.md).
 */

/** @typedef {{ startMs: number, pxPerDay: number, stickyLeftPx?: number }} TimelineScale */

export const DRAG_ALLOWLIST = Object.freeze({
  studioAllocationBars: true,
  projectMemberGantt: true,
  projectMilestoneTimeline: false,
  taskTimeAllocations: false,
});

/**
 * Local calendar midnight ms for YYYY-MM-DD (or ISO date prefix).
 * @param {string} ymd
 */
export function ymdToUtcDayMs(ymd) {
  const s = String(ymd || '').slice(0, 10);
  const [y, m, d] = s.split('-').map(Number);
  if (!y || !m || !d) return NaN;
  return Date.UTC(y, m - 1, d);
}

/**
 * @param {number} ms
 * @returns {string} YYYY-MM-DD
 */
export function utcDayMsToYmd(ms) {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Convert a client X within the scrollable timeline content to a day (floored).
 * @param {number} clientX
 * @param {DOMRect} trackRect getBoundingClientRect of the date track (not sticky label col)
 * @param {TimelineScale} scale
 * @param {number} [scrollLeft=0]
 */
export function clientXToDateYmd(clientX, trackRect, scale, scrollLeft = 0) {
  const sticky = scale.stickyLeftPx || 0;
  const xInContent = clientX - trackRect.left + scrollLeft - sticky;
  const days = Math.floor(xInContent / scale.pxPerDay);
  return utcDayMsToYmd(scale.startMs + days * 86400000);
}

/**
 * @param {string} ymd
 * @param {TimelineScale} scale
 */
export function dateYmdToX(ymd, scale) {
  const ms = ymdToUtcDayMs(ymd);
  if (!Number.isFinite(ms) || !Number.isFinite(scale.startMs)) return 0;
  const days = Math.round((ms - scale.startMs) / 86400000);
  return (scale.stickyLeftPx || 0) + days * scale.pxPerDay;
}

/**
 * Snap a preview range to whole days while dragging.
 * @param {string} startYmd
 * @param {string} endYmd
 * @param {number} deltaDays
 */
export function shiftRangeByDays(startYmd, endYmd, deltaDays) {
  const s = ymdToUtcDayMs(startYmd);
  const e = ymdToUtcDayMs(endYmd);
  if (!Number.isFinite(s) || !Number.isFinite(e)) {
    return { start_date: startYmd, end_date: endYmd };
  }
  const day = 86400000;
  return {
    start_date: utcDayMsToYmd(s + deltaDays * day),
    end_date: utcDayMsToYmd(e + deltaDays * day),
  };
}

/**
 * Cancel token for in-flight drag when zoom/scale changes.
 */
export function createDragSession() {
  let cancelled = false;
  return {
    cancel() {
      cancelled = true;
    },
    get cancelled() {
      return cancelled;
    },
  };
}
