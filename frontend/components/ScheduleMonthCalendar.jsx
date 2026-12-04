'use client';

import { useMemo, useState } from 'react';
import {
  addDays,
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

/** REF 霧玻璃 chip：專案色只當細邊與淡暈，正文用 ink，不做實心彩塊 */
function chipStyle(color) {
  const base = color || 'var(--accent-mist)';
  return {
    background: `color-mix(in srgb, ${base} 14%, rgba(255,255,255,0.55))`,
    border: '1px solid rgba(255,255,255,0.65)',
    borderLeft: `2px solid color-mix(in srgb, ${base} 70%, #12141a)`,
    color: 'var(--ink)',
    boxShadow:
      'inset 0 1px 0 rgba(255,255,255,0.85), 0 1px 0 rgba(18,20,26,0.03)',
    backdropFilter: 'blur(10px) saturate(140%)',
    WebkitBackdropFilter: 'blur(10px) saturate(140%)',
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
  const [openDays, setOpenDays] = useState(() => new Set());
  const [dateError, setDateError] = useState('');

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const day of days) {
      const key = ymd(day);
      const hits = events.filter((ev) => ev.start && ev.end && ev.start <= key && ev.end >= key);
      map.set(key, hits);
    }
    return map;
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
            className="glass-well h-8 w-8 grid place-items-center text-[15px] leading-none text-[var(--ink)]"
            onClick={() => setCursor((d) => addMonths(d, -1))}
            aria-label="上個月"
          >
            ‹
          </button>
          <p className="min-w-[8.5rem] text-center text-[13px] font-semibold tracking-tight text-[var(--ink)] tabular-nums">
            {format(cursor, 'yyyy年M月')}
          </p>
          <button
            type="button"
            className="glass-well h-8 w-8 grid place-items-center text-[15px] leading-none text-[var(--ink)]"
            onClick={() => setCursor((d) => addMonths(d, 1))}
            aria-label="下個月"
          >
            ›
          </button>
        </div>
        <button
          type="button"
          className="btn-glass h-8 px-3 text-[11px] font-semibold text-[var(--ink)]"
          onClick={() => setCursor(startOfMonth(new Date()))}
        >
          回到本月
        </button>
      </div>

      {/* 壓克力霧玻璃板：透出冷灰 substrate，不是死白卡片 */}
      <div
        className="overflow-hidden rounded-[22px]"
        style={{
          background: 'rgba(255,255,255,0.48)',
          border: '1px solid rgba(255,255,255,0.72)',
          boxShadow:
            'inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -1px 1px rgba(18,20,26,0.04), 0 0 0 1px rgba(18,20,26,0.04), 0 24px 48px -32px rgba(18,20,26,0.28)',
          backdropFilter: 'blur(28px) saturate(170%)',
          WebkitBackdropFilter: 'blur(28px) saturate(170%)',
        }}
      >
        <div
          className="grid grid-cols-7"
          style={{ gap: 1, background: 'rgba(18,20,26,0.06)' }}
        >
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="px-1 py-2.5 text-center text-[10px] font-semibold tracking-[0.06em] text-[var(--mist)]"
              style={{ background: 'rgba(255,255,255,0.28)' }}
            >
              {w}
            </div>
          ))}
          {days.map((day) => {
            const key = ymd(day);
            const inMonth = isSameMonth(day, cursor);
            const hits = byDay.get(key) || [];
            const collapsed = !openDays.has(key);
            const visible = collapsed ? hits.slice(0, 2) : hits;
            const hiddenCount = hits.length - 2;
            const today = isToday(day);
            return (
              <div
                key={key}
                className="flex min-h-[7rem] flex-col p-1.5"
                style={{
                  background: today
                    ? 'color-mix(in srgb, var(--accent-mist) 12%, rgba(255,255,255,0.42))'
                    : inMonth
                      ? 'rgba(255,255,255,0.36)'
                      : 'rgba(255,255,255,0.18)',
                }}
              >
                <div className="mb-1 flex justify-end">
                  <span
                    className={[
                      'inline-flex min-w-[1.4rem] items-center justify-center px-1 text-[11px] tabular-nums leading-none',
                      today
                        ? 'rounded-full bg-[var(--ember)] px-1.5 py-0.5 font-semibold text-white'
                        : inMonth
                          ? 'font-medium text-[var(--ink-soft)]'
                          : 'text-[var(--mist)]',
                    ].join(' ')}
                  >
                    {format(day, 'd')}
                  </span>
                </div>

                {/* 事件區垂直置中偏下：避免「每格頂部釘一條」的刺眼置頂感 */}
                <ul className="mt-auto flex flex-col justify-end gap-1 pb-0.5">
                  {visible.map((ev) => (
                    <li key={ev.id}>
                      <button
                        type="button"
                        draggable={false}
                        onClick={() => {
                          if (!readOnly) openEditor(ev);
                        }}
                        className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium leading-tight tracking-tight ${
                          ev.completed ? 'line-through opacity-65' : ''
                        }`}
                        style={chipStyle(ev.color)}
                        title={`${ev.title}${ev.completed ? ' · 已完成' : ''} ${ev.start} → ${ev.end}`}
                      >
                        {ev.title}
                      </button>
                    </li>
                  ))}
                  {hits.length > 2 ? (
                    <li>
                      <button
                        type="button"
                        className="px-1 text-[10px] font-semibold text-[var(--mist)] underline-offset-2 hover:text-[var(--ink)] hover:underline"
                        onClick={() =>
                          setOpenDays((prev) => {
                            const next = new Set(prev);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            return next;
                          })
                        }
                      >
                        {openDays.has(key) ? '收合' : `+${hiddenCount}`}
                      </button>
                    </li>
                  ) : null}
                </ul>
              </div>
            );
          })}
        </div>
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
