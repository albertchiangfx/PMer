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

function shiftRange(start, end, targetStart) {
  const s = parseISO(String(start).slice(0, 10));
  const e = parseISO(String(end).slice(0, 10));
  const len = Math.max(0, differenceInCalendarDays(e, s));
  const nextStart = parseISO(String(targetStart).slice(0, 10));
  return { start: ymd(nextStart), end: ymd(addDays(nextStart, len)) };
}

/**
 * 月曆：點色塊改這一段的日期。不拖曳。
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
  const [drag, setDrag] = useState(null);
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="h-8 w-8 rounded-full border border-slate-200 bg-white text-slate-700"
            onClick={() => setCursor((d) => addMonths(d, -1))}
            aria-label="上個月"
          >
            ‹
          </button>
          <p className="min-w-[8rem] text-center text-sm font-semibold text-slate-900">
            {format(cursor, 'yyyy年M月')}
          </p>
          <button
            type="button"
            className="h-8 w-8 rounded-full border border-slate-200 bg-white text-slate-700"
            onClick={() => setCursor((d) => addMonths(d, 1))}
            aria-label="下個月"
          >
            ›
          </button>
        </div>
        <button
          type="button"
          className="text-xs font-semibold text-slate-700 underline"
          onClick={() => setCursor(startOfMonth(new Date()))}
        >
          回到本月
        </button>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200">
        {WEEKDAYS.map((w) => (
          <div key={w} className="bg-slate-50 px-1 py-1.5 text-center text-[11px] font-semibold text-slate-500">
            {w}
          </div>
        ))}
        {days.map((day) => {
          const key = ymd(day);
          const inMonth = isSameMonth(day, cursor);
          const hits = byDay.get(key) || [];
          const hot = drag?.over === key;
          return (
            <div
              key={key}
              className={`min-h-[5.5rem] bg-white p-1 ${inMonth ? '' : 'bg-slate-50/80'} ${hot ? 'ring-2 ring-inset ring-slate-800' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
              }}
            >
              <div className="mb-1 flex justify-end">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] tabular-nums ${
                    isToday(day) ? 'bg-slate-900 text-white' : inMonth ? 'text-slate-800' : 'text-slate-400'
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </div>
              <ul className="space-y-0.5">
                {(openDays.has(key) ? hits : hits.slice(0, 3)).map((ev) => (
                  <li key={ev.id}>
                    <button
                      type="button"
                      draggable={false}
                      onClick={() => {
                        if (!readOnly) openEditor(ev);
                      }}
                      className={`block w-full truncate rounded px-1 py-0.5 text-left text-[10px] font-medium text-white ${
                        ev.completed ? 'line-through opacity-70' : ''
                      }`}
                      style={{ background: ev.color || '#334155' }}
                      title={`${ev.title}${ev.completed ? ' · 已完成' : ''} ${ev.start} → ${ev.end}`}
                    >
                      {ev.title}
                    </button>
                  </li>
                ))}
                {hits.length > 3 ? (
                  <li>
                    <button
                      type="button"
                      className="px-1 text-[10px] font-medium text-slate-600 underline-offset-2 hover:underline"
                      onClick={() =>
                        setOpenDays((prev) => {
                          const next = new Set(prev);
                          if (next.has(key)) next.delete(key);
                          else next.add(key);
                          return next;
                        })
                      }
                    >
                      {openDays.has(key) ? '收合' : `還有 ${hits.length - 3} 項`}
                    </button>
                  </li>
                ) : null}
              </ul>
            </div>
          );
        })}
      </div>

      {events.length === 0 ? <p className="text-sm text-slate-500">{emptyLabel}</p> : null}

      {editing && !readOnly ? (
        <form
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void commit(editing, draft.start, draft.end);
          }}
        >
          <div>
            <p className="text-sm font-semibold text-slate-900">{editing.title}</p>
          </div>
          <label className="text-[11px] text-slate-500">
            開始
            <input
              type="date"
              required
              value={draft.start}
              onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))}
              className="mt-1 block rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-900"
            />
          </label>
          <label className="text-[11px] text-slate-500">
            結束
            <input
              type="date"
              required
              value={draft.end}
              onChange={(e) => setDraft((d) => ({ ...d, end: e.target.value }))}
              className="mt-1 block rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-900"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            儲存
          </button>
          <button
            type="button"
            className="text-sm text-slate-500"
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
