'use client';

import { useEffect, useMemo } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import { api } from '../lib/api';
import { MILESTONE_DATA_CHANGED_EVENT } from '../lib/dashboard-sync';

function fmtEndShort(d) {
  if (!d) return '—';
  try {
    const x = String(d).slice(0, 10);
    const [, m, day] = x.split('-');
    return m && day ? `${m}/${day}` : '—';
  } catch {
    return '—';
  }
}

function statusZh(s) {
  switch (String(s || '').toLowerCase()) {
    case 'completed':
    case 'done':
      return '完成';
    case 'paused':
      return '暫停';
    case 'cancelled':
      return '取消';
    case 'wrapping':
      return '收尾';
    case 'active':
    case 'in_progress':
      return '進行';
    default:
      return '規劃';
  }
}

/**
 * Dashboard：各專案里程碑完成度（進度條）與今日任務列（含個人任務；不含專案甘特排程）。
 * `projects` 應僅含「目前檢視成員」相關專案；若傳入 `personalTasks` 則不再重複請求個人任務 API。
 *
 * @param {object[]} [todayAssignments] — 今日與分配區間重疊的列（含 projectId、kind）
 * @param {object[]} [personalTasks] — 若由父層傳入則使用之，否則內部 useSWR 取得
 */
export default function DashboardProjectWidget({
  viewerId,
  projects,
  todayAssignments = [],
  personalTasks: personalTasksFromParent,
  compact = false,
  /** 桌面 Dashboard：區塊填滿中間捲動區，僅任務列表內捲動 */
  inFrame = false,
  hideTitle = false,
}) {
  const projectIds = useMemo(() => projects.map((p) => p.id).filter(Boolean), [projects]);

  const todayByProject = useMemo(() => {
    const m = {};
    for (const row of todayAssignments) {
      const pid = row.projectId != null ? String(row.projectId).toLowerCase() : '';
      if (!pid) continue;
      if (!m[pid]) m[pid] = [];
      m[pid].push(row);
    }
    return m;
  }, [todayAssignments]);

  const summaryKey =
    viewerId && projectIds.length
      ? ['milestone-sum', viewerId, [...projectIds].sort().join('|')]
      : null;
  const { data: summary = {}, mutate: mutateSummary, isLoading: summaryLoading } = useSWR(
    summaryKey,
    () => api.getMilestoneSummaryByProjects(projectIds)
  );

  useEffect(() => {
    const onMilestonesChanged = () => {
      mutateSummary();
    };
    window.addEventListener(MILESTONE_DATA_CHANGED_EVENT, onMilestonesChanged);
    return () => window.removeEventListener(MILESTONE_DATA_CHANGED_EVENT, onMilestonesChanged);
  }, [mutateSummary]);

  const summaryByPid = useMemo(() => {
    const o = {};
    for (const [k, v] of Object.entries(summary)) {
      o[String(k).toLowerCase()] = v;
    }
    return o;
  }, [summary]);

  const { data: personalTasksFromSwr = [] } = useSWR(
    personalTasksFromParent !== undefined ? null : viewerId ? ['personal-tasks', viewerId] : null,
    () => api.getPersonalTasks({ member_id: viewerId })
  );
  const personalTasks =
    personalTasksFromParent !== undefined ? personalTasksFromParent : personalTasksFromSwr;

  /** 含僅有個人任務、未出現在甘特／分配裡的專案 */
  const projectsForList = useMemo(() => {
    const byKey = new Map();
    for (const p of projects) {
      byKey.set(String(p.id).toLowerCase(), p);
    }
    for (const t of personalTasks) {
      const k = String(t.project_id || '').toLowerCase();
      if (!k || byKey.has(k)) continue;
      byKey.set(k, {
        id: t.project_id,
        name: t.project_name || '專案',
        color: t.project_color || '#5b6f9a',
        end_date: null,
        status: 'planning',
        client_name: null,
      });
    }
    return Array.from(byKey.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [projects, personalTasks]);

  const progressFor = (pid) => {
    if (summaryLoading) return { pct: 0, empty: false, loading: true };
    const s = summaryByPid[String(pid).toLowerCase()];
    if (!s || !s.total) return { pct: 0, empty: true, loading: false };
    return { pct: Math.round((s.completed / s.total) * 100), empty: false, loading: false };
  };

  const sectionMt = inFrame ? '' : '';
  const sectionPad = '';
  const sectionLayout =
    inFrame && !compact
      ? 'flex flex-col flex-1 h-full min-h-[var(--dashboard-tasks-min-height,300px)] overflow-hidden'
      : '';

  const sectionTitle = hideTitle ? null : (
    <div className="pb-3 flex flex-wrap items-baseline justify-between gap-2 md:gap-3">
      <h2 className="text-[17px] font-semibold">今天先看這幾件</h2>
      {viewerId ? (
        <Link href="/tasks" className="text-[13px] text-[var(--mist)] hover:text-[var(--ink)]">
          全部任務 →
        </Link>
      ) : null}
    </div>
  );

  if (!viewerId) {
    return (
      <section className={sectionMt}>
        {sectionTitle}
      </section>
    );
  }

  if (!projectsForList.length) {
    return (
      <section className={sectionMt}>
        {sectionTitle}
        <p className="text-sm" style={{ color: 'var(--ink-soft)' }}>
          今天沒有要先看的事。
        </p>
      </section>
    );
  }

  const listScrollClass =
    inFrame && !compact
      ? `scroll-pane ${sectionPad} pb-3 md:pb-6 flex-1 min-h-0 divide-y divide-stone-200/75`
      : `${sectionPad} pb-3 md:pb-6 ${compact ? 'space-y-2.5' : 'divide-y divide-stone-200/75'}`;

  return (
    <section className={`${sectionMt} ${sectionLayout}`}>
      <div className={`${sectionPad} shrink-0`}>{sectionTitle}</div>

      <div className={listScrollClass}>
        {projectsForList.map((p) => {
          const idLc = String(p.id).toLowerCase();
          const { pct, empty, loading: msLoading } = progressFor(p.id);
          const dayRows = todayByProject[idLc] || [];
          const taskRows = dayRows.filter((r) => r.kind === 'task');
          const personalForProject = personalTasks.filter(
            (t) => String(t.project_id || '').toLowerCase() === idLc
          );
          const showActivityStrip = taskRows.length > 0 || personalForProject.length > 0;
          const st = String(p.status || '').toLowerCase();
          const metaLine = `${st === 'wrapping' ? '收尾 · ' : ''}${fmtEndShort(p.end_date)} · ${statusZh(p.status)}`;

          if (compact) {
            return (
              <article key={p.id} className="border-b border-slate-900/10">
                <Link
                  href={`/projects/${p.id}`}
                  draggable={false}
                  className="flex items-stretch gap-3 cursor-pointer py-2.5"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="truncate text-[15px] font-medium text-[var(--ink)]">
                          {p.name}
                        </h3>
                        <span className="shrink-0 text-base tabular-nums text-[var(--ink)]">
                          {msLoading ? '…' : empty ? '—' : pct}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[var(--mist)] truncate">{metaLine}</p>
                    </div>
                  </div>
                </Link>

                {showActivityStrip ? (
                  <ul className="px-2.5 py-2 space-y-2 border-b border-slate-100">
                    {taskRows.map((row) => (
                      <li key={row.key}>
                        <Link
                          href={row.projectId ? `/projects/${row.projectId}` : row.href}
                          className="block min-w-0 cursor-pointer active:opacity-80"
                        >
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {row.title}
                          </p>
                          <p className="text-[12px] text-stone-500 mt-0.5">
                            {row.remainingWord !== '—' && row.remainingAbs != null
                              ? `${row.remainingWord} ${row.remainingAbs} 工作日 · `
                              : ''}
                            {row.badge}
                          </p>
                        </Link>
                      </li>
                    ))}
                    {personalForProject.map((t) => (
                      <li key={`pt-${t.id}`}>
                        <Link
                          href={t.project_id ? `/projects/${t.project_id}` : '/tasks'}
                          className="block min-w-0 active:opacity-80"
                        >
                          <p
                            className={`text-sm truncate ${
                              t.urgent ? 'font-semibold text-slate-900' : 'font-medium text-stone-700'
                            }`}
                          >
                            {t.title}
                          </p>
                          <p className="text-[12px] text-stone-500 mt-0.5">個人任務</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-2.5 py-2 text-[12px] text-stone-400 border-b border-slate-100">
                    今日此專案無任務列
                  </p>
                )}

              </article>
            );
          }

          return (
            <div key={p.id} className="py-2.5">
              <div className="grid grid-cols-[1fr_auto] items-baseline gap-3 py-0.5">
                <div className="min-w-0">
                  <Link
                    href={`/projects/${p.id}`}
                    className="truncate text-[15px] font-medium tracking-tight text-[var(--ink)]"
                  >
                    {p.name}
                  </Link>
                  <p className="mt-0.5 text-[12px] text-[var(--mist)]">{metaLine}</p>
                  {!msLoading && empty && (
                    <p className="mt-0.5 text-[12px] text-[var(--mist)]">這案還沒有階段</p>
                  )}
                </div>
                <span className="text-2xl tabular-nums tracking-tight text-[var(--ink)]">
                  {msLoading ? '…' : empty ? '—' : pct}
                </span>
              </div>

              {showActivityStrip ? (
                <div className="mt-2.5 ml-0.5 flex items-start gap-3 pl-3 border-l border-stone-200/90 min-w-0">
                  <div className="flex flex-1 flex-wrap items-start gap-x-5 gap-y-2 min-w-0">
                    {taskRows.map((row) => (
                      <div
                        key={row.key}
                        className="text-[12px] leading-snug min-w-0 max-w-[11rem] sm:max-w-[14rem]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Link
                            href={row.projectId ? `/projects/${row.projectId}` : row.href}
                            className="font-semibold text-slate-900 hover:text-[var(--ember)] truncate cursor-pointer"
                            style={{ fontFamily: "'Noto Sans TC', sans-serif" }}
                          >
                            {row.title}
                          </Link>
                        </div>
                        <p className="mt-0.5 pl-3 text-[12px] text-stone-400 truncate">
                          {row.remainingWord !== '—' && row.remainingAbs != null
                            ? `${row.remainingWord} ${row.remainingAbs} 個工作日 · `
                            : ''}
                          {row.badge}
                        </p>
                      </div>
                    ))}
                    {personalForProject.map((t) => (
                      <div
                        key={`pt-${t.id}`}
                        className="text-[12px] leading-snug min-w-0 max-w-[11rem] sm:max-w-[14rem]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Link
                            href={t.project_id ? `/projects/${t.project_id}` : '/tasks'}
                            className={`truncate hover:text-slate-900 ${
                              t.urgent
                                ? 'font-semibold text-slate-900'
                                : 'font-medium text-stone-700'
                            }`}
                            style={{ fontFamily: "'Noto Sans TC', sans-serif" }}
                          >
                            {t.title}
                          </Link>
                        </div>
                        <p className="mt-0.5 pl-3 text-[12px] text-stone-400">個人任務</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
