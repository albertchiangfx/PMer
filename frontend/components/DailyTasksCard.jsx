'use client';

import { useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { api } from '../lib/api';

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayYmd() {
  return ymd(new Date());
}
function addDaysYmd(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/** 到期日說成人話：今天／明天／逾期 N 天／12/8 */
export function dueLabel(due) {
  if (!due) return null;
  const d = String(due).slice(0, 10);
  const t = todayYmd();
  if (d === t) return { text: '今天', tone: 'accent' };
  if (d === addDaysYmd(1)) return { text: '明天', tone: '' };
  if (d < t) {
    const diff = Math.round((new Date(t) - new Date(d)) / 86400000);
    return { text: `逾期 ${diff} 天`, tone: 'bad' };
  }
  const [, m, day] = d.split('-');
  return { text: `${Number(m)}/${Number(day)}`, tone: '' };
}

const DUE_PRESETS = [
  { key: 'today', label: '今天', value: () => todayYmd() },
  { key: 'tomorrow', label: '明天', value: () => addDaysYmd(1) },
  { key: 'none', label: '不設', value: () => null },
];

/**
 * 日常任務：一行輸入、Enter 新增；勾選完成；星號標急件。
 * 專案可選，不用先開專案才能記一件事。
 */
export default function DailyTasksCard({
  memberId,
  projects = [],
  title = '日常任務',
  limit,
  showFooterLink = false,
  className = '',
  /** 外框：預設白霧玻璃；首頁舞台上用 'glass-night' */
  surface = 'glass',
}) {
  const key = memberId ? ['personal-tasks', memberId] : null;
  const { data: tasks = [], mutate, isLoading } = useSWR(key, () =>
    api.getPersonalTasks({ member_id: memberId }).then((r) => (Array.isArray(r) ? r : []))
  );
  const [text, setText] = useState('');
  const [duePreset, setDuePreset] = useState('today');
  const [projectId, setProjectId] = useState('');
  const pendingRef = useRef(0);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const openProjects = useMemo(
    () => projects.filter((p) => !['completed', 'cancelled', 'done'].includes(String(p.status))),
    [projects]
  );

  // 列表順序穩定：第一次看到時記下位置，之後勾完成／標急件都不換位置，避免連點時點到滑上來的下一筆。
  // 這次勾掉的留在原位（劃線），下次進頁面才沉到下面。
  const orderRef = useRef(new Map());
  const initialLoadedRef = useRef(false);
  const seqRef = useRef(0);
  const stickyRef = useRef(new Set());
  for (const t of tasks) {
    if (!orderRef.current.has(t.id)) {
      const realId = t.id;
      // 新建立的（含樂觀暫存）放最上面
      orderRef.current.set(realId, initialLoadedRef.current ? -++seqRef.current : orderRef.current.size);
    }
  }
  const byStableOrder = (a, b) => (orderRef.current.get(a.id) ?? 0) - (orderRef.current.get(b.id) ?? 0);
  const open = tasks.filter((t) => !t.done_at || stickyRef.current.has(t.id)).sort(byStableOrder);
  const done = tasks.filter((t) => t.done_at && !stickyRef.current.has(t.id));
  if (tasks.length && !isLoading) initialLoadedRef.current = true;
  const openCount = open.filter((t) => !t.done_at).length;
  const visibleOpen = limit ? open.slice(0, limit) : open;
  const hiddenCount = open.length - visibleOpen.length;

  async function add(e) {
    e?.preventDefault();
    const title = text.trim();
    if (!title || !memberId) return;
    setError('');
    const preset = DUE_PRESETS.find((p) => p.key === duePreset);
    const proj = openProjects.find((p) => String(p.id) === projectId);
    const tmpId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimistic = {
      id: tmpId,
      title,
      due_date: preset?.value() || null,
      project_id: projectId || null,
      project_name: proj?.name,
      project_color: proj?.color,
      urgent: false,
      done_at: null,
    };
    // 不鎖輸入框：每一筆各自送出，快速連續輸入也不會掉資料
    setText('');
    setDuePreset('today');
    inputRef.current?.focus();
    pendingRef.current += 1;
    mutate((cur = []) => [optimistic, ...cur], { revalidate: false });
    try {
      const created = await api.createPersonalTask({
        team_member_id: memberId,
        title,
        due_date: optimistic.due_date,
        project_id: projectId || null,
      });
      if (created?.id) orderRef.current.set(created.id, orderRef.current.get(tmpId) ?? -++seqRef.current);
      mutate(
        (cur = []) =>
          cur.map((x) =>
            x.id === tmpId ? { ...optimistic, ...created, project_name: proj?.name, project_color: proj?.color } : x
          ),
        { revalidate: false }
      );
    } catch (err) {
      mutate((cur = []) => cur.filter((x) => x.id !== tmpId), { revalidate: false });
      setError(`「${title.slice(0, 20)}」沒有存到，請再試一次。`);
    } finally {
      pendingRef.current -= 1;
      if (pendingRef.current === 0) mutate();
    }
  }

  const inFlight = useRef(new Set());
  async function patch(t, body) {
    // 同一筆還在送出時忽略重複點擊（避免連點兩下送出兩次 done:true）
    if (inFlight.current.has(t.id)) return;
    inFlight.current.add(t.id);
    if (body.done !== undefined) stickyRef.current.add(t.id);
    mutate(
      (cur = []) =>
        cur.map((x) =>
          x.id === t.id
            ? {
                ...x,
                ...body,
                done_at: body.done === undefined ? x.done_at : body.done ? new Date().toISOString() : null,
              }
            : x
        ),
      { revalidate: false }
    );
    try {
      await api.updatePersonalTask(t.id, body);
    } catch {
      setError('更新失敗，已還原。');
    } finally {
      inFlight.current.delete(t.id);
      mutate();
    }
  }

  async function remove(t) {
    mutate((cur = []) => cur.filter((x) => x.id !== t.id), { revalidate: false });
    try {
      await api.deletePersonalTask(t.id);
    } catch {
      setError('刪除失敗，已還原。');
    }
    mutate();
  }

  return (
    <section className={`${surface} flex flex-col p-5 md:p-6 ${className}`} aria-label={title}>
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-medium tracking-[-0.02em]">{title}</h2>
        <span className="text-[13px] text-[var(--mist)] tabular">
          {isLoading ? '…' : `${openCount} 件待做`}
        </span>
      </header>

      <form onSubmit={add} className="mt-4">
        <div className="flex items-center gap-2 rounded-xl bg-[var(--well)] pl-4 pr-1.5 py-1.5 ring-1 ring-[var(--line)] focus-within:ring-2 focus-within:ring-[var(--accent)]">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="記一件要做的事，按 Enter"
            className="flex-1 min-w-0 !border-0 !bg-transparent !shadow-none py-1.5 text-[14px] focus:!shadow-none"
            aria-label="新增任務"
            maxLength={500}
            disabled={!memberId}
          />
          <button type="submit" className={`${text.trim() ? 'btn-ink' : 'btn-ghost !opacity-60'} !min-h-[34px] !px-3`} disabled={!text.trim()}>
            新增
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <span className="text-[12px] text-[var(--mist)]">到期</span>
          <div className="seg" role="group" aria-label="新任務的到期日">
            {DUE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={duePreset === p.key}
                onClick={() => setDuePreset(p.key)}
                className="!min-h-[28px] !px-3 !text-[12px]"
              >
                {p.label}
              </button>
            ))}
          </div>
          {openProjects.length > 0 && (
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="h-[34px] px-3 text-[12px] max-w-[180px]"
              aria-label="所屬專案"
            >
              <option value="">不屬於專案</option>
              {openProjects.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
        {error ? <p className="mt-2 text-[12px] text-[var(--bad)]">{error}</p> : null}
      </form>

      <ul className="mt-4 row-list -mx-2">
        {isLoading && !tasks.length
          ? [0, 1, 2].map((i) => (
              <li key={i} className="px-2 py-3">
                <div className="skeleton h-4 w-2/3" />
              </li>
            ))
          : null}
        {!isLoading && openCount === 0 && open.length === 0 ? (
          <li className="px-2 py-6 text-center text-[14px] text-[var(--mist)]">
            沒有待辦。有新的事就寫在上面。
          </li>
        ) : null}
        {visibleOpen.map((t) => (
          <TaskRow key={t.id} t={t} onPatch={patch} onRemove={remove} />
        ))}
        {done.slice(0, limit ? 2 : 20).map((t) => (
          <TaskRow key={t.id} t={t} onPatch={patch} onRemove={remove} />
        ))}
      </ul>

      {(showFooterLink || hiddenCount > 0) && (
        <Link
          href="/tasks"
          className="mt-3 self-start text-[13px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          {hiddenCount > 0 ? `還有 ${hiddenCount} 件 →` : '全部任務 →'}
        </Link>
      )}
    </section>
  );
}

function TaskRow({ t, onPatch, onRemove }) {
  const done = !!t.done_at;
  const due = dueLabel(t.due_date);
  const tmp = String(t.id).startsWith('tmp-');
  return (
    <li className={`group flex items-center gap-3 px-2 py-2.5 rounded-xl row-hover ${tmp ? 'opacity-60' : ''}`}>
      <button
        type="button"
        onClick={() => onPatch(t, { done: !done })}
        disabled={tmp}
        className={`h-6 w-6 sm:h-5 sm:w-5 shrink-0 rounded-md grid place-items-center ring-1 transition ${
          done ? 'bg-[var(--ink)] ring-[var(--ink)] text-[var(--on-ink)]' : 'ring-[var(--line-strong)] bg-[var(--well)] hover:ring-[var(--ink)]'
        }`}
        aria-label={done ? `標回未完成：${t.title}` : `完成：${t.title}`}
      >
        {done ? (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="m5 12.5 4.5 4.5L19 7.5" />
          </svg>
        ) : null}
      </button>
      <div className="min-w-0 flex-1">
        <p
          className={`line-clamp-2 break-words text-[14px] leading-snug ${done ? 'text-[var(--mist)] line-through' : 'text-[var(--ink)]'}`}
          title={t.title}
        >
          {t.title}
        </p>
        {t.project_name ? (
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--mist)]">
            <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: t.project_color || 'var(--mist)' }} />
            {t.project_name}
          </p>
        ) : null}
      </div>
      {due && !done ? <span className={`chip !min-h-[22px] !px-2 !text-[12px] ${due.tone}`}>{due.text}</span> : null}
      <button
        type="button"
        onClick={() => onPatch(t, { urgent: !t.urgent })}
        disabled={tmp || done}
        className={`h-10 w-9 -mr-2 sm:h-7 sm:w-7 grid place-items-center rounded-lg transition ${
          t.urgent ? 'text-[var(--accent)]' : 'text-[var(--faint)] sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100'
        }`}
        aria-label={t.urgent ? '取消急件' : '標成急件'}
        title={t.urgent ? '急件' : '標成急件'}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill={t.urgent ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8">
          <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => onRemove(t)}
        disabled={tmp}
        className="h-10 w-9 sm:h-7 sm:w-7 grid place-items-center rounded-lg text-[var(--faint)] sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 hover:text-[var(--bad)]"
        aria-label={`刪除：${t.title}`}
        title="刪除"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </li>
  );
}
