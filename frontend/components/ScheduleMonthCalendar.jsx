'use client';

import { useMemo, useState } from 'react';
import useSWR from 'swr';
import * as Popover from '@radix-ui/react-popover';
import { useIsMobileLayout } from '../lib/use-mobile-layout';
import { ChevronLeft, ChevronRight, Plus, Lock, Users, Trash2 } from 'lucide-react';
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
import { api } from '../lib/api';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
const MAX_LANES = 4;
const MAX_SINGLES = 3;
const REMINDER_COLOR = { personal: '#8fa3c4', team: '#1f3a68' };

function ymd(d) {
  return format(d, 'yyyy-MM-dd');
}
const d10 = (v) => String(v || '').slice(0, 10);
const md = (v) => d10(v).slice(5).replace('-', '/');

/** 多天的事：每週切一段、分泳道（Apple / Google 月曆做法），一週內只寫一次名字。 */
function layoutWeek(weekDays, spans) {
  const wStart = ymd(weekDays[0]);
  const wEnd = ymd(weekDays[6]);
  const segs = spans
    .filter((ev) => d10(ev.start) <= wEnd && d10(ev.end) >= wStart)
    .map((ev) => {
      const s = d10(ev.start);
      const e = d10(ev.end);
      return {
        ev,
        from: s < wStart ? 0 : differenceInCalendarDays(parseISO(s), weekDays[0]),
        to: e > wEnd ? 6 : differenceInCalendarDays(parseISO(e), weekDays[0]),
        contL: s < wStart,
        contR: e > wEnd,
      };
    })
    .sort(
      (a, b) =>
        a.from - b.from ||
        d10(a.ev.start).localeCompare(d10(b.ev.start)) ||
        d10(b.ev.end).localeCompare(d10(a.ev.end))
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

function tint(c, pct) {
  return `color-mix(in srgb, ${c} ${pct}%, white)`;
}
function deepen(c) {
  return `color-mix(in srgb, ${c} 62%, #16213a)`;
}

const EMPTY_FORM = { title: '', start: '', end: '', time: '', scope: 'personal' };

/**
 * 月曆（Apple 月檢視的讀法）：
 * - 日期在右上；週末淡灰底；國定假日寫在日期左邊。
 * - 多天的事 = 一條淡色橫條；單天的事 = 一行「色條＋名稱＋時間」。
 * - showReminders：點空白處直接加「跟專案無關」的事項／提醒（預設只有自己看得到）。
 */
export default function ScheduleMonthCalendar({
  events = [],
  onCommit,
  onDelete,
  readOnly = false,
  emptyLabel = '這個月沒有排程',
  showReminders = false,
  showHolidays = false,
}) {
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const isMobile = useIsMobileLayout();
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ start: '', end: '' });
  const [busy, setBusy] = useState(false);
  const [openWeeks, setOpenWeeks] = useState(() => new Set());
  const [dateError, setDateError] = useState('');
  // 浮動小窗：{ day, ev? }，ev 有值 = 編輯提醒
  const [pop, setPop] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);
  const rangeFrom = ymd(days[0]);
  const rangeTo = ymd(days[days.length - 1]);

  const { data: reminders = [], mutate: mutateReminders } = useSWR(
    showReminders ? ['calendar-events', rangeFrom, rangeTo] : null,
    () => api.getCalendarEvents({ from: rangeFrom, to: rangeTo })
  );

  const years = [...new Set([rangeFrom.slice(0, 4), rangeTo.slice(0, 4)])];
  const { data: holidays = [] } = useSWR(
    showHolidays ? ['tw-holidays', ...years] : null,
    async () => (await Promise.all(years.map((y) => api.getPublicHolidays({ year: y, countries: ['TW'] }).catch(() => [])))).flat()
  );
  const holidayByDay = useMemo(() => {
    const m = new Map();
    for (const h of holidays) {
      const name = h?.localName || h?.name;
      // 一般週末也被標成「國定假日」→ 不寫，只留真正有名字的節日
      if (h?.date && name && name !== '國定假日' && !m.has(d10(h.date))) m.set(d10(h.date), name);
    }
    return m;
  }, [holidays]);

  const allEvents = useMemo(() => {
    const rs = reminders.map((r) => ({
      id: `r-${r.id}`,
      rid: r.id,
      title: r.title,
      start: d10(r.start_date),
      end: d10(r.end_date),
      time: r.start_time || '',
      color: REMINDER_COLOR[r.scope] || REMINDER_COLOR.personal,
      kind: 'reminder',
      scope: r.scope,
      mine: r.mine,
      owner: r.owner_name,
    }));
    return [...events.filter((e) => e.start && e.end), ...rs];
  }, [events, reminders]);

  const weeks = useMemo(() => {
    const spans = allEvents.filter((e) => d10(e.start) !== d10(e.end));
    const singles = allEvents.filter((e) => d10(e.start) === d10(e.end));
    const out = [];
    for (let i = 0; i < days.length; i += 7) {
      const wd = days.slice(i, i + 7);
      const singlesByDay = wd.map((d) =>
        singles
          .filter((e) => d10(e.start) === ymd(d))
          .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
      );
      out.push({ key: ymd(wd[0]), days: wd, singlesByDay, ...layoutWeek(wd, spans) });
    }
    return out;
  }, [days, allEvents]);

  const openEditor = (ev) => {
    setEditing(ev);
    setDateError('');
    setDraft({ start: d10(ev.start), end: d10(ev.end) });
  };

  const openNew = (day) => {
    if (!showReminders) return;
    setForm({ ...EMPTY_FORM, start: day, end: day });
    setFormError('');
    setPop({ day });
  };
  const openReminder = (ev, anchorDay) => {
    setForm({ title: ev.title, start: ev.start, end: ev.end, time: ev.time || '', scope: ev.scope || 'personal' });
    setFormError('');
    setPop({ day: anchorDay, ev });
  };
  const clickEvent = (ev, anchorDay) => {
    if (ev.kind === 'reminder') openReminder(ev, anchorDay);
    else if (!readOnly) openEditor(ev);
  };

  const saveReminder = async () => {
    const title = form.title.trim();
    if (!title) return setFormError('寫一下是什麼事');
    if (!form.start) return setFormError('選一個日期');
    const end = form.end || form.start;
    if (end < form.start) return setFormError('結束日不能早於開始日');
    const body = { title, start_date: form.start, end_date: end, start_time: form.time || null, scope: form.scope };
    setBusy(true);
    try {
      if (pop?.ev) await api.updateCalendarEvent(pop.ev.rid, body);
      else await api.createCalendarEvent(body);
      await mutateReminders();
      setPop(null);
    } catch (err) {
      setFormError(err?.message || '沒有存進去');
    } finally {
      setBusy(false);
    }
  };
  const deleteReminder = async () => {
    if (!pop?.ev || !confirm(`刪除「${pop.ev.title}」？`)) return;
    setBusy(true);
    try {
      await api.deleteCalendarEvent(pop.ev.rid);
      await mutateReminders();
      setPop(null);
    } catch (err) {
      setFormError(err?.message || '刪除失敗');
    } finally {
      setBusy(false);
    }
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

  const toggleWeek = (key) =>
    setOpenWeeks((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const popDayItems = pop && !pop.ev ? allEvents.filter((e) => d10(e.start) <= pop.day && d10(e.end) >= pop.day) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-[24px] leading-none tracking-[-0.02em] text-[var(--ink)] tabular-nums">
          <span className="font-semibold">{format(cursor, 'M月')}</span>{' '}
          <span className="font-light text-[var(--mist)]">{format(cursor, 'yyyy')}</span>
        </h3>
        <div className="flex items-center gap-1.5">
          {showReminders ? (
            <button
              type="button"
              className="btn-glass !min-h-0 h-8 gap-1 px-3 text-[12px]"
              onClick={() => {
                const t = ymd(new Date());
                openNew(isSameMonth(parseISO(t), cursor) ? t : ymd(cursor));
              }}
            >
              <Plus size={14} strokeWidth={2} /> 新增事項
            </button>
          ) : null}
          <div className="ml-1 flex items-center rounded-lg bg-white/70 p-0.5 shadow-[inset_0_0_0_1px_var(--line)]">
            <button
              type="button"
              className="grid h-7 w-7 place-items-center rounded-md text-[var(--ink-soft)] hover:bg-white"
              onClick={() => setCursor((d) => addMonths(d, -1))}
              aria-label="上個月"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="h-7 rounded-md px-2.5 text-[12px] font-medium text-[var(--ink)] hover:bg-white"
              onClick={() => setCursor(startOfMonth(new Date()))}
            >
              今天
            </button>
            <button
              type="button"
              className="grid h-7 w-7 place-items-center rounded-md text-[var(--ink-soft)] hover:bg-white"
              onClick={() => setCursor((d) => addMonths(d, 1))}
              aria-label="下個月"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <Popover.Root open={!!pop} onOpenChange={(o) => !o && setPop(null)}>
        <div className="glass overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--line)]">
            {WEEKDAYS.map((w, i) => (
              <div
                key={w}
                className={`px-2.5 py-2 text-right text-[13px] ${i === 0 || i === 6 ? 'text-[var(--faint)]' : 'text-[var(--ink-soft)]'}`}
              >
                {w}
              </div>
            ))}
          </div>

          {weeks.map((week, wi) => {
            const expanded = openWeeks.has(week.key);
            const shownLanes = expanded ? week.laneCount : Math.min(week.laneCount, MAX_LANES);
            return (
              <div
                key={week.key}
                className={`relative grid grid-cols-7 ${wi < weeks.length - 1 ? 'border-b border-[var(--line)]' : ''}`}
                style={{
                  gridTemplateRows: `32px repeat(${shownLanes}, 22px) minmax(0, 1fr)`,
                  minHeight: expanded ? undefined : 'clamp(5.5rem, 11vw, 8.75rem)',
                }}
              >
                {/* 底層：日期格（點空白處新增事項） */}
                {week.days.map((day, di) => {
                  const key = ymd(day);
                  const inMonth = isSameMonth(day, cursor);
                  const today = isToday(day);
                  const weekend = di === 0 || di === 6;
                  const holiday = holidayByDay.get(key);
                  return (
                    <div
                      key={key}
                      role={showReminders ? 'button' : undefined}
                      tabIndex={showReminders ? -1 : undefined}
                      onClick={() => openNew(key)}
                      className={`relative flex items-start justify-between gap-1 ${di > 0 ? 'border-l border-[var(--line)]' : ''} px-2 pt-1.5 ${
                        showReminders ? 'cursor-cell' : ''
                      }`}
                      style={{
                        gridColumn: di + 1,
                        gridRow: '1 / -1',
                        background: weekend || !inMonth ? 'rgba(22,33,58,0.028)' : 'transparent',
                      }}
                    >
                      {pop?.day === key ? <Popover.Anchor className="pointer-events-none absolute inset-0" /> : null}
                      <span className="hidden min-w-0 truncate pt-[3px] text-[11px] text-[var(--mist)] sm:block" title={holiday || undefined}>
                        {holiday || ''}
                      </span>
                      <span
                        className={[
                          'grid h-[26px] min-w-[26px] shrink-0 place-items-center rounded-full px-1 text-[15px] tabular-nums leading-none',
                          today
                            ? 'bg-[var(--accent)] font-semibold text-white'
                            : inMonth
                              ? weekend
                                ? 'text-[var(--mist)]'
                                : 'font-medium text-[var(--ink)]'
                              : 'text-[var(--faint)]',
                        ].join(' ')}
                      >
                        {format(day, 'd')}
                      </span>
                    </div>
                  );
                })}

                {/* 多天：淡色橫條 */}
                {week.segs
                  .filter((sg) => sg.lane < shownLanes)
                  .map((sg) => {
                    const ev = sg.ev;
                    const c = ev.color || '#8fa3c4';
                    const anchorDay = ymd(week.days[sg.from]);
                    return (
                      <button
                        key={`${ev.id}-${week.key}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clickEvent(ev, anchorDay);
                        }}
                        className={`relative z-[1] my-[2px] flex min-w-0 items-center gap-2 px-2 text-left text-[12px] font-medium leading-none ${
                          ev.completed ? 'opacity-55 line-through' : ''
                        } ${readOnly && ev.kind !== 'reminder' ? 'cursor-default' : 'hover:brightness-[0.97]'}`}
                        style={{
                          gridColumn: `${sg.from + 1} / ${sg.to + 2}`,
                          gridRow: sg.lane + 2,
                          marginLeft: sg.contL ? 0 : 4,
                          marginRight: sg.contR ? 0 : 4,
                          background: tint(c, 26),
                          color: deepen(c),
                          borderRadius: `${sg.contL ? 0 : 'var(--r-s)'} ${sg.contR ? 0 : 'var(--r-s)'} ${sg.contR ? 0 : 'var(--r-s)'} ${sg.contL ? 0 : 'var(--r-s)'}`,
                        }}
                        title={`${ev.title}  ${md(ev.start)} – ${md(ev.end)}`}
                      >
                        {ev.kind === 'reminder' && ev.scope !== 'team' ? <Lock size={10} className="shrink-0 opacity-60" /> : null}
                        <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                        {!sg.contR && sg.to - sg.from >= 2 ? (
                          <span className="hidden shrink-0 text-[11px] font-normal opacity-70 sm:inline">到 {md(ev.end)}</span>
                        ) : null}
                      </button>
                    );
                  })}

                {/* 單天：一行 色條＋名稱＋時間 */}
                {week.days.map((day, di) => {
                  const key = ymd(day);
                  const items = week.singlesByDay[di];
                  const hiddenLanes = week.segs.filter((sg) => sg.lane >= shownLanes && sg.from <= di && sg.to >= di).length;
                  const shown = expanded ? items : items.slice(0, MAX_SINGLES);
                  const more = items.length - shown.length + hiddenLanes;
                  if (!items.length && !more && !(expanded && di === 0)) return null;
                  return (
                    <div
                      key={`s-${key}`}
                      className="relative z-[1] flex min-w-0 flex-col gap-px px-0.5 pb-1.5 pt-0.5 sm:px-1"
                      style={{ gridColumn: di + 1, gridRow: shownLanes + 2, pointerEvents: 'none' }}
                    >
                      {shown.map((ev) => {
                        const c = ev.color || '#8fa3c4';
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              clickEvent(ev, key);
                            }}
                            className={`pointer-events-auto flex h-[18px] w-full min-w-0 items-center gap-1 rounded sm:h-[20px] sm:w-auto sm:gap-1.5 sm:px-1 text-left text-[11px] sm:text-[12px] leading-none text-[var(--ink)] hover:bg-[var(--paper-2)] ${
                              ev.completed ? 'opacity-55 line-through' : ''
                            }`}
                            title={`${ev.title}${ev.time ? `  ${ev.time}` : ''}`}
                          >
                            <span className="h-3 w-[2px] shrink-0 rounded-full sm:w-[3px]" style={{ background: c }} />
                            <span className="min-w-0 flex-1 truncate leading-[1.3]">{ev.title}</span>
                            {ev.time ? (
                              <span className="hidden shrink-0 text-[11px] tabular-nums text-[var(--faint)] lg:inline">{ev.time}</span>
                            ) : null}
                          </button>
                        );
                      })}
                      {more > 0 || (expanded && di === 0) ? (
                        <button
                          type="button"
                          className="pointer-events-auto self-start rounded px-1 text-[11px] font-medium text-[var(--mist)] hover:bg-[var(--paper-2)] hover:text-[var(--ink)]"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWeek(week.key);
                          }}
                        >
                          {expanded ? '收合' : `+${more} 件`}
                        </button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        <Popover.Portal>
          <Popover.Content
            side={isMobile ? 'bottom' : 'right'}
            align={isMobile ? 'center' : 'start'}
            sideOffset={6}
            collisionPadding={12}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              document.getElementById('cal-reminder-title')?.focus();
            }}
            className="z-[80] w-[300px] rounded-2xl border border-white/80 bg-white/95 p-4 shadow-[0_24px_60px_-20px_rgba(22,33,58,0.35)] backdrop-blur-xl"
          >
            {pop ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveReminder();
                }}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[12px] text-[var(--mist)]">
                    {pop.ev ? (pop.ev.mine ? '編輯事項' : `${pop.ev.owner || '同事'} 的事項`) : `${md(pop.day)}（${WEEKDAYS[parseISO(pop.day).getDay()]}）`}
                  </p>
                  {pop.ev?.mine ? (
                    <button
                      type="button"
                      onClick={deleteReminder}
                      disabled={busy}
                      className="grid h-7 w-7 place-items-center rounded-full text-[var(--bad)] hover:bg-[var(--bad-soft)]"
                      aria-label="刪除事項"
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>

                {popDayItems.length ? (
                  <ul className="-mt-1 flex flex-col gap-0.5 border-b border-[var(--line)] pb-2.5">
                    {popDayItems.slice(0, 6).map((ev) => (
                      <li key={ev.id}>
                        <button
                          type="button"
                          onClick={() => clickEvent(ev, pop.day)}
                          className="flex w-full min-w-0 items-center gap-2 rounded-md px-1 py-1 text-left text-[13px] text-[var(--ink)] hover:bg-[var(--paper-2)]"
                        >
                          <span className="h-3 w-[3px] shrink-0 rounded-full" style={{ background: ev.color || '#8fa3c4' }} />
                          <span className="min-w-0 flex-1 truncate">{ev.title}</span>
                          <span className="shrink-0 text-[11px] tabular-nums text-[var(--faint)]">
                            {ev.time || (d10(ev.start) !== d10(ev.end) ? `到 ${md(ev.end)}` : '')}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <input
                  id="cal-reminder-title"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="新增事項，例如：牙醫、繳房租"
                  maxLength={255}
                  disabled={!!pop.ev && !pop.ev.mine}
                  className="h-9 px-3 text-[14px]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-[var(--mist)]">
                    開始
                    <input
                      type="date"
                      lang="zh-TW"
                      value={form.start}
                      onChange={(e) => setForm((f) => ({ ...f, start: e.target.value, end: f.end < e.target.value ? e.target.value : f.end }))}
                      disabled={!!pop.ev && !pop.ev.mine}
                      className="mt-1 block h-8 w-full px-2 text-[12px]"
                    />
                  </label>
                  <label className="text-[11px] text-[var(--mist)]">
                    結束
                    <input
                      type="date"
                      lang="zh-TW"
                      value={form.end}
                      min={form.start}
                      onChange={(e) => setForm((f) => ({ ...f, end: e.target.value }))}
                      disabled={!!pop.ev && !pop.ev.mine}
                      className="mt-1 block h-8 w-full px-2 text-[12px]"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[11px] text-[var(--mist)]">
                    時間
                    <input
                      type="time"
                      lang="zh-TW"
                      value={form.time}
                      onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                      disabled={!!pop.ev && !pop.ev.mine}
                      className="block h-8 w-[104px] px-2 text-[12px]"
                    />
                  </label>
                <div className="seg" role="group" aria-label="誰看得到">
                  <button
                    type="button"
                    aria-pressed={form.scope === 'personal'}
                    disabled={!!pop.ev && !pop.ev.mine}
                    onClick={() => setForm((f) => ({ ...f, scope: 'personal' }))}
                  >
                    <Lock size={12} className="mr-1 inline" /> 只有我
                  </button>
                  <button
                    type="button"
                    aria-pressed={form.scope === 'team'}
                    disabled={!!pop.ev && !pop.ev.mine}
                    onClick={() => setForm((f) => ({ ...f, scope: 'team' }))}
                  >
                    <Users size={12} className="mr-1 inline" /> 全公司
                  </button>
                </div>
                </div>
                {formError ? <p className="text-[12px] text-[var(--bad)]">{formError}</p> : null}
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn-ghost !min-h-[32px] !px-3 text-[12px]" onClick={() => setPop(null)}>
                    取消
                  </button>
                  {!pop.ev || pop.ev.mine ? (
                    <button type="submit" disabled={busy} className="btn-ink !min-h-[32px] !px-4 text-[12px]">
                      儲存
                    </button>
                  ) : null}
                </div>
              </form>
            ) : null}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {allEvents.length === 0 ? (
        <p className="text-[13px] text-[var(--mist)]">
          {emptyLabel}
          {showReminders ? '。點任何一天就能加事項。' : ''}
        </p>
      ) : null}

      {editing && !readOnly ? (
        <form
          className="glass flex flex-wrap items-end gap-3 !rounded-2xl p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void commit(editing, draft.start, draft.end);
          }}
        >
          <p className="text-sm font-semibold text-[var(--ink)]">{editing.title}</p>
          <label className="text-[12px] text-[var(--mist)]">
            開始
            <input
              type="date"
                      lang="zh-TW"
              required
              value={draft.start}
              onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))}
              className="mt-1 block px-2 py-1.5 text-sm text-[var(--ink)]"
            />
          </label>
          <label className="text-[12px] text-[var(--mist)]">
            結束
            <input
              type="date"
                      lang="zh-TW"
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
            className="btn-ghost text-sm"
            onClick={() => {
              setDateError('');
              setEditing(null);
            }}
          >
            取消
          </button>
          {dateError ? <p className="w-full text-sm text-[var(--bad)]">{dateError}</p> : null}
          {onDelete && editing.kind === 'allocation' ? (
            <button
              type="button"
              disabled={busy}
              className="text-xs font-semibold text-[var(--bad)]"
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
