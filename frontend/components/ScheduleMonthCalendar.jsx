'use client';

import { useMemo, useState } from 'react';
import {
    addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

function ymd(d) {
  return format(d, 'yyyy-MM-dd');
}

const MAX_LANES = 4;

/**
 * 把事件切成「每週一段」並分配泳道（Google / Apple 月曆做法）：
 * 同一件事在一週內只畫一條橫跨的長條，名字只寫一次。
 */
function layoutWeek(weekDays, events) {
  const wStart = ymd(weekDays[0]);
  const wEnd = ymd(weekDays[6]);
  const segs = events
    .filter((ev) => ev.start && ev.end && String(ev.start).slice(0, 10) <= wEnd && String(ev.end).slice(0, 10) >= wStart)
    .map((ev) => {
      const s = String(ev.start).slice(0, 10);
      const e = String(ev.end).slice(0, 10);
      const from = s < wStart ? 0 : differenceInCalendarDays(parseISO(s), weekDays[0]);
      const to = e > wEnd ? 6 : differenceInCalendarDays(parseISO(e), weekDays[0]);
      return { ev, from, to, contL: s < wStart, contR: e > wEnd };
    })
    // 依原始開始日排：跨週的長案每週都留在同一條泳道附近，不會跳來跳去
    .sort(
      (a, b) =>
        a.from - b.from ||
        String(a.ev.start).localeCompare(String(b.ev.start)) ||
        String(b.ev.end).localeCompare(String(a.ev.end))
    );
  const lanes = [];
  for (const seg of segs) {
    let lane = lanes.findIndex((end) => end < seg.from);
    if (lane === -1) {
      lane = lanes.length;
      lanes.push(seg.to);
    } else lanes[lane] = seg.to;
    seg.lane = lane;
  }
  return { segs, laneCount: lanes.length };
}

function barStyle(color, seg) {
  const c = color || 'var(--accent-mist)';
  const r = 6;
  return {
    background: `color-mix(in srgb, ${c} 24%, rgba(255,255,255,0.9))`,
    boxShadow: seg.contL ? 'none' : `inset 3px 0 0 ${c}`,
    WebkitMaskImage: seg.contL ? 'linear-gradient(90deg, rgba(0,0,0,0.35), #000 18px)' : undefined,
    maskImage: seg.contL ? 'linear-gradient(90deg, rgba(0,0,0,0.35), #000 18px)' : undefined,
    borderTopLeftRadius: seg.contL ? 0 : r,
    borderBottomLeftRadius: seg.contL ? 0 : r,
    borderTopRightRadius: seg.contR ? 0 : r,
    borderBottomRightRadius: seg.contR ? 0 : r,
    color: 'var(--ink)',
  };
}

/**
 * 月曆：點色塊改這一段的日期。不拖曳。
 * 視覺對齊 VISUAL_DIRECTION：霧玻璃面板坐在冷灰 substrate 上。
 */
export default function ScheduleMonthCalendar({
  events = [],
  onCommit,
  onDelete,
  readOnly = false,
  emptyLabel = '這個月沒有排程',
}) {
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ start: '', end: '' });
  const [busy, setBusy] = useState(false);
  const [openWeeks, setOpenWeeks] = useState(() => new Set());
  const [dateError, setDateError] = useState('');

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const weeks = useMemo(() => {
    const out = [];
    for (let i = 0; i < days.length; i += 7) {
      const wd = days.slice(i, i + 7);
      out.push({ key: ymd(wd[0]), days: wd, ...layoutWeek(wd, events) });
    }
    return out;
  }, [days, events]);

  const openEditor = (ev) => {
    setEditing(ev);
    setDateError('');
    setDraft({ start: String(ev.start).slice(0, 10), end: String(ev.end).slice(0, 10) });
  };

  const commit = async (ev, start, end) => {
    if (!onCommit || !start || !end) return;
    if (start > end) {
      setDateError('結束日不能早於開始日');
      return;
    }
    setDateError('');
    setBusy(true);
    try {
      await onCommit(ev, start, end);
      setEditing(null);
    } catch (err) {
      alert(err?.message || '日期沒有存進去');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="btn-glass !h-8 !min-h-0 !w-8 !p-0 text-[16px] leading-none"
            onClick={() => setCursor((d) => addMonths(d, -1))}
            aria-label="上個月"
          >
            ‹
          </button>
          <p className="min-w-[7.5rem] text-center text-[15px] font-semibold tracking-tight text-[var(--ink)] tabular-nums">
            {format(cursor, 'yyyy年M月')}
          </p>
          <button
            type="button"
            className="btn-glass !h-8 !min-h-0 !w-8 !p-0 text-[16px] leading-none"
            onClick={() => setCursor((d) => addMonths(d, 1))}
            aria-label="下個月"
          >
            ›
          </button>
        </div>
        <button
          type="button"
          className="btn-glass !min-h-0 h-8 px-3.5 text-[12px]"
          onClick={() => setCursor(startOfMonth(new Date()))}
        >
          回到本月
        </button>
      </div>

      <div className="glass overflow-hidden !rounded-[20px]">
        <div className="grid grid-cols-7 border-b border-[var(--line)]">
          {WEEKDAYS.map((w, i) => (
            <div
              key={w}
              className={`py-2.5 text-center text-[12px] font-medium ${i === 0 || i === 6 ? 'text-[var(--faint)]' : 'text-[var(--mist)]'}`}
            >
              {w}
            </div>
          ))}
        </div>

        {weeks.map((week, wi) => {
          const expanded = openWeeks.has(week.key);
          const shownLanes = expanded ? week.laneCount : Math.min(week.laneCount, MAX_LANES);
          const hiddenByDay = week.days.map((_, di) =>
            week.segs.filter((sg) => sg.lane >= shownLanes && sg.from <= di && sg.to >= di).length
          );
          const hasHidden = hiddenByDay.some(Boolean);
          // 被藏起來的事：同一段連續日期只標一次「還有 N 件」，不是每格重複
          const moreRuns = [];
          for (let di = 0; di < 7; di += 1) {
            if (!hiddenByDay[di] || (di > 0 && hiddenByDay[di - 1])) continue;
            let end = di;
            while (end < 6 && hiddenByDay[end + 1]) end += 1;
            const n = week.segs.filter((sg) => sg.lane >= shownLanes && sg.from <= end && sg.to >= di).length;
            moreRuns.push({ from: di, to: end, n });
          }
          return (
            <div
              key={week.key}
              className={`relative grid grid-cols-7 ${wi < weeks.length - 1 ? 'border-b border-[var(--line)]' : ''}`}
              style={{
                gridTemplateRows: `30px repeat(${shownLanes}, 26px) ${hasHidden || expanded ? '22px' : ''} minmax(10px, 1fr)`,
                minHeight: `${Math.max(5.25, 2.2 + shownLanes * 1.65 + (hasHidden || expanded ? 1.4 : 0))}rem`,
              }}
            >
              {/* 底層：日期格（含日期數字），佔滿整週高度 */}
              {week.days.map((day, di) => {
                const inMonth = isSameMonth(day, cursor);
                const today = isToday(day);
                const weekend = di === 0 || di === 6;
                return (
                  <div
                    key={ymd(day)}
                    className={`${di > 0 ? 'border-l border-[var(--line)]' : ''} px-2 pt-1.5`}
                    style={{
                      gridColumn: di + 1,
                      gridRow: '1 / -1',
                      background: !inMonth
                        ? 'rgba(20,26,38,0.025)'
                        : weekend
                          ? 'rgba(31,58,104,0.035)'
                          : 'transparent',
                    }}
                  >
                    <span
                      className={[
                        'inline-grid h-6 min-w-6 place-items-center rounded-full px-1 text-[12px] tabular-nums',
                        today
                          ? 'bg-[var(--accent)] font-semibold text-white'
                          : inMonth
                            ? 'font-medium text-[var(--ink)]'
                            : 'text-[var(--faint)]',
                      ].join(' ')}
                    >
                      {format(day, 'd')}
                    </span>
                  </div>
                );
              })}

              {/* 上層：橫跨的事件條 */}
              {week.segs
                .filter((sg) => sg.lane < shownLanes)
                .map((sg) => {
                  const ev = sg.ev;
                  return (
                    <button
                      key={`${ev.id}-${week.key}`}
                      type="button"
                      draggable={false}
                      onClick={() => {
                        if (!readOnly) openEditor(ev);
                      }}
                      className={`relative z-[1] mb-[3px] flex h-[23px] min-w-0 items-center self-end truncate px-2 text-left text-[12px] font-medium leading-none transition-[filter] hover:brightness-[0.97] ${
                        readOnly ? 'cursor-default' : ''
                      } ${ev.completed ? 'opacity-55 line-through' : ''}`}
                      style={{
                        gridColumn: `${sg.from + 1} / ${sg.to + 2}`,
                        gridRow: sg.lane + 2,
                        marginLeft: sg.contL ? 2 : 4,
                        marginRight: sg.contR ? 2 : 4,
                        paddingLeft: sg.contL ? 8 : 10,
                        ...barStyle(ev.color, sg),
                      }}
                      title={`${ev.title}${ev.completed ? '（已完成）' : ''}  ${String(ev.start).slice(5, 10).replace('-', '/')} – ${String(ev.end).slice(5, 10).replace('-', '/')}`}
                    >
                      <span className="truncate">
                        {ev.title}
                      </span>
                    </button>
                  );
                })}

              {/* 超過 3 條：每天顯示「+N」，點開整週 */}
              {expanded ? (
                <button
                  type="button"
                  className="relative z-[1] self-center justify-self-start px-2 text-[12px] font-medium text-[var(--mist)] hover:text-[var(--ink)]"
                  style={{ gridColumn: 1, gridRow: shownLanes + 2 }}
                  onClick={() => setOpenWeeks((prev) => { const next = new Set(prev); next.delete(week.key); return next; })}
                >
                  收合
                </button>
              ) : (
                moreRuns.map((run) => (
                  <button
                    key={`more-${week.key}-${run.from}`}
                    type="button"
                    className="relative z-[1] mx-1 self-center justify-self-start rounded-md px-1.5 text-[12px] font-medium text-[var(--mist)] hover:bg-[var(--paper-2)] hover:text-[var(--ink)]"
                    style={{ gridColumn: `${run.from + 1} / ${run.to + 2}`, gridRow: shownLanes + 2 }}
                    onClick={() => setOpenWeeks((prev) => new Set(prev).add(week.key))}
                  >
                    <span className="sm:hidden">+{run.n}</span>
                    <span className="hidden sm:inline">還有 {run.n} 件 ⌄</span>
                  </button>
                ))
              )}
            </div>
          );
        })}
      </div>

      {events.length === 0 ? <p className="text-sm text-[var(--mist)]">{emptyLabel}</p> : null}

      {editing && !readOnly ? (
        <form
          className="glass flex flex-wrap items-end gap-3 rounded-[16px] p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void commit(editing, draft.start, draft.end);
          }}
        >
          <div>
            <p className="text-sm font-semibold text-[var(--ink)]">{editing.title}</p>
          </div>
          <label className="text-[11px] text-[var(--mist)]">
            開始
            <input
              type="date"
              required
              value={draft.start}
              onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))}
              className="mt-1 block px-2 py-1.5 text-sm text-[var(--ink)]"
            />
          </label>
          <label className="text-[11px] text-[var(--mist)]">
            結束
            <input
              type="date"
              required
              value={draft.end}
              onChange={(e) => setDraft((d) => ({ ...d, end: e.target.value }))}
              className="mt-1 block px-2 py-1.5 text-sm text-[var(--ink)]"
            />
          </label>
          <button type="submit" disabled={busy} className="btn-ink px-3 py-2 text-sm disabled:opacity-50">
            儲存
          </button>
          <button
            type="button"
            className="text-sm text-[var(--mist)]"
            onClick={() => {
              setDateError('');
              setEditing(null);
            }}
          >
            取消
          </button>
          {dateError ? <p className="w-full text-sm text-rose-700">{dateError}</p> : null}
          {onDelete && editing.kind === 'allocation' ? (
            <button
              type="button"
              disabled={busy}
              className="text-xs font-semibold text-rose-600"
              onClick={async () => {
                setBusy(true);
                try {
                  await onDelete(editing);
                  setEditing(null);
                } catch (err) {
                  alert(err?.message || '刪除失敗');
                } finally {
                  setBusy(false);
                }
              }}
            >
              刪除這筆分配
            </button>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
