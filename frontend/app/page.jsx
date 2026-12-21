'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  isValid,
  isWeekend,
  parseISO,
} from 'date-fns';
import { api } from '../lib/api';
import DashboardProjectWidget from '../components/DashboardProjectWidget';
import DailyTasksCard from '../components/DailyTasksCard';
import CompanyLogo from '../components/CompanyLogo';
import LightStage from '../components/LightStage';
import SchedulePanel from '../components/SchedulePanel';
import { SCHEDULE_DATA_CHANGED_EVENT } from '../lib/dashboard-sync';
import { useIsMobileLayout } from '../lib/use-mobile-layout';
import { isClosedProjectStatus } from '../lib/utils';

/** 本地曆「今天」YYYY-MM-DD（避免 toISOString() 用 UTC 與台灣等地差一天） */
function localCalendarYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** YYYY-MM-DD for API dates (may be ISO strings with time). */
function toYmd(v) {
  if (v == null || v === '') return null;
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

/**
 * 僅用「這一列分配」的 start_date / end_date 判斷是否涵蓋 today（不用任務整體區間）。
 * 避免：成員時段已結束，但因任務仍進行中而誤出現在「今日」。
 */
function sliceDatesOverlapToday(raw, todayYmd) {
  const start = toYmd(raw?.start_date);
  const end = toYmd(raw?.end_date);
  if (!start && !end) return false;
  if (start && end) return start <= todayYmd && end >= todayYmd;
  if (start && !end) return start <= todayYmd;
  if (!start && end) return end >= todayYmd;
  return false;
}

/** `GET /tasks?team_member_id=` 回傳的 `allocations` 陣列中，是否有該成員的一段與 today 重疊。 */
function memberTaskSlicesOverlapToday(task, viewerId, todayYmd) {
  const allocs = Array.isArray(task?.allocations) ? task.allocations : [];
  for (const a of allocs) {
    if (!memberIdEquals(a?.team_member_id, viewerId)) continue;
    if (sliceDatesOverlapToday({ start_date: a.start_date, end_date: a.end_date }, todayYmd))
      return true;
  }
  return false;
}

/**
 * Dashboard「今日」任務 fallback：優先看 time_allocation 區間是否蓋到今天；
 * 若該成員在任務上已有分配列，但區間與任務主檔日期不一致導致沒蓋到今天，仍用任務起訖判斷（新指派／舊資料常見）。
 */
function viewerTaskEligibleForTodayOverview(task, viewerId, todayYmd) {
  if (memberTaskSlicesOverlapToday(task, viewerId, todayYmd)) return true;
  const allocs = Array.isArray(task?.allocations) ? task.allocations : [];
  const hasViewerAlloc = allocs.some((a) => memberIdEquals(a?.team_member_id, viewerId));
  if (!hasViewerAlloc) return false;
  return sliceDatesOverlapToday({ start_date: task.start_date, end_date: task.end_date }, todayYmd);
}

function allocationProgressPct(startYmd, endYmd, todayYmd) {
  try {
    const s = parseISO(toYmd(startYmd) || startYmd);
    const e = parseISO(toYmd(endYmd) || endYmd);
    const t = parseISO(todayYmd);
    if (!isValid(s) || !isValid(e) || !isValid(t)) return 0;
    const total = differenceInCalendarDays(e, s) + 1;
    if (total <= 0) return 0;
    const elapsed = differenceInCalendarDays(t, s) + 1;
    return Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
  } catch {
    return 0;
  }
}

/** Weekdays remaining from tomorrow through end (negative if overdue). */
function businessDaysDelta(todayYmd, endYmd) {
  if (!todayYmd || !endYmd) return null;
  const todayD = parseISO(todayYmd);
  const endD = parseISO(endYmd);
  if (!isValid(todayD) || !isValid(endD)) return null;

  if (endD.getTime() >= todayD.getTime()) {
    const start = addDays(todayD, 1);
    if (start.getTime() > endD.getTime()) return 0;
    const days = eachDayOfInterval({ start, end: endD });
    return days.filter((d) => !isWeekend(d)).length;
  }

  const start = addDays(endD, 1);
  const end = addDays(todayD, -1);
  if (start.getTime() > end.getTime()) return 0;
  const days = eachDayOfInterval({ start, end });
  return -days.filter((d) => !isWeekend(d)).length;
}

/** 成員 UUID 比對（API / localStorage 大小寫可能不一致） */
function memberIdEquals(a, b) {
  return String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();
}

export default function Dashboard() {
  const isMobileLayout = useIsMobileLayout();
  const [me, setMe] = useState(null);
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [viewerId, setViewerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [dataTick, setDataTick] = useState(0);

  const isAdmin = me?.role === 'admin';

  const loadCore = useCallback(async () => {
    const [meRow, m, a, p] = await Promise.all([
      api.me().catch(() => null),
      api.getTeamMembers(),
      api.getAllocations(),
      api.getProjects(),
    ]);
    setMe(meRow && typeof meRow === 'object' ? meRow : null);
    setMembers(Array.isArray(m) ? m : []);
    setAllocations(Array.isArray(a) ? a : []);
    setProjects(Array.isArray(p) ? p : []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadCore()
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadCore, dataTick]);

  useEffect(() => {
    if (!members.length) return;

    // Non-admin: lock viewer to self.
    if (!isAdmin) {
      const selfId = me?.team_member_id ? String(me.team_member_id) : '';
      if (selfId && viewerId !== selfId) setViewerId(selfId);
      return;
    }

    // 已選的人若不在名單內（被刪除等）→ 改選仍在的成員
    if (viewerId && !members.some((m) => memberIdEquals(m.id, viewerId))) {
      const firstActive = members.find((m) => m.status === 'active') || members[0];
      if (firstActive) setViewerId(String(firstActive.id));
      return;
    }

    // 尚未選人時才自動帶入；選定後 members 再 refetch 不會覆寫下拉（避免 hot swap 無效）
    if (viewerId) return;

    try {
      const saved = localStorage.getItem('sp.viewerMemberId');
      if (saved) {
        const found = members.find((m) => memberIdEquals(m.id, saved));
        if (found) {
          setViewerId(String(found.id));
          return;
        }
      }
    } catch {
      // ignore
    }
    const firstActive = members.find((m) => m.status === 'active') || members[0];
    if (firstActive) setViewerId(String(firstActive.id));
  }, [members, viewerId, isAdmin, me?.team_member_id]);

  useEffect(() => {
    if (!viewerId) return;
    if (!isAdmin) return;
    try {
      localStorage.setItem('sp.viewerMemberId', String(viewerId));
    } catch {
      // ignore
    }
  }, [viewerId, isAdmin]);

  useEffect(() => {
    if (!viewerId || !members.length) return;
    const viewer = members.find((m) => memberIdEquals(m.id, viewerId));
    if (!viewer) return;
    try {
      localStorage.setItem('sp.viewerMemberName', viewer.name || '');
      localStorage.setItem('sp.viewerMemberRole', viewer.role || '');
    } catch {
      // ignore
    }
  }, [viewerId, members]);

  /** Prefer project allocations (single source of truth); legacy time_allocations no longer drive今日. */
  const { data: viewerTasks = [], mutate: mutateViewerTasks, isLoading: viewerTasksLoading } = useSWR(
    viewerId ? ['viewer-tasks', viewerId] : null,
    ([, id]) =>
      api.getTasks({ team_member_id: id }).then((rows) => (Array.isArray(rows) ? rows : [])),
    { revalidateOnFocus: false }
  );

  const { data: personalTasks = [], mutate: mutatePersonalTasks, isLoading: personalTasksLoading } = useSWR(
    viewerId ? ['personal-tasks', viewerId] : null,
    ([, id]) => api.getPersonalTasks({ member_id: id }),
    { revalidateOnFocus: false }
  );

  useEffect(() => {
    const onScheduleSync = () => {
      setDataTick((t) => t + 1);
      mutateViewerTasks();
      mutatePersonalTasks();
    };
    window.addEventListener(SCHEDULE_DATA_CHANGED_EVENT, onScheduleSync);
    return () => window.removeEventListener(SCHEDULE_DATA_CHANGED_EVENT, onScheduleSync);
  }, [mutateViewerTasks, mutatePersonalTasks]);

  const todayYmd = localCalendarYmd();
  const now = new Date();
  const weekdayLabel = now.toLocaleDateString('zh-TW', { weekday: 'long' });
  const monthLabel = now.toLocaleDateString('zh-TW', { year: 'numeric', month: 'long' });
  const dayNum = now.getDate();

  const mergedForViewer = useMemo(() => {
    if (!viewerId) return [];
    return allocations
      .filter((a) => memberIdEquals(a.member_id, viewerId))
      .map((a) => ({ raw: a, kind: 'project' }));
  }, [viewerId, allocations]);

  const todayTaskRows = useMemo(() => {
    const today = todayYmd;
    const inRange = mergedForViewer.filter((item) => sliceDatesOverlapToday(item.raw, today));
    inRange.sort((a, b) =>
      String(a.raw.start_date || a.raw.task_start_date || '').localeCompare(
        String(b.raw.start_date || b.raw.task_start_date || '')
      )
    );

    const taskProjectIds = new Set(
      inRange
        .filter((x) => x.kind === 'task' && x.raw.project_id)
        .map((x) => String(x.raw.project_id).toLowerCase())
    );
    const visibleToday = inRange.filter(({ raw, kind }) => {
      if (kind !== 'project') return true;
      const pid = String(raw.project_id || '').toLowerCase();
      return !taskProjectIds.has(pid);
    });

    const baseRows = visibleToday.map(({ raw, kind }) => {
      const endForDelta = toYmd(raw.end_date) || toYmd(raw.task_end_date);
      const remaining = endForDelta ? businessDaysDelta(today, endForDelta) : null;
      const tone =
        remaining == null
          ? 'text-slate-500'
          : remaining < 0
            ? 'text-rose-600'
            : remaining <= 1
              ? 'text-amber-700'
              : 'text-slate-600';
      const remainingAbs = remaining == null ? null : Math.abs(remaining);
      const remainingWord = remaining == null ? '—' : remaining >= 0 ? '剩餘' : '逾期';

      const accentColor = raw.project_color || '#5b6f9a';
      const notesTrim = typeof raw.notes === 'string' && raw.notes.trim() ? raw.notes.trim() : '';
      const title =
        kind === 'task'
          ? raw.task_name || '（未命名任務）'
          : notesTrim || raw.project_name || '（專案）';
      const subtitle =
        kind === 'task'
          ? `${raw.project_name || '—'} · ${String(raw.start_date || '').slice(0, 10)} → ${String(raw.end_date || '').slice(0, 10)}${raw.notes ? ` · ${raw.notes}` : ''}`
          : `${notesTrim ? `${raw.project_name || '—'} · ` : ''}${String(raw.start_date || '').slice(0, 10)} → ${String(raw.end_date || '').slice(0, 10)}${
              raw.project_client_name ? ` · ${raw.project_client_name}` : ''
            }${!notesTrim && raw.notes ? ` · ${raw.notes}` : ''}`;
      const badge = kind === 'task' ? raw.task_status || '—' : '這案';
      const href = raw.project_id ? `/projects/${raw.project_id}` : '/tasks';
      const s0 = toYmd(raw.start_date) || toYmd(raw.task_start_date);
      const e0 = toYmd(raw.end_date) || toYmd(raw.task_end_date);
      const progressPct = allocationProgressPct(s0, e0, today);

      return {
        key: `${kind}-${raw.id}`,
        kind,
        raw,
        projectId: raw.project_id || null,
        href,
        title,
        subtitle,
        accentColor,
        badge,
        progressPct,
        remainingTone: tone,
        remainingWord,
        remainingAbs,
      };
    });

    // 同一任務多筆時段重疊「今天」時只顯示一列；並讓 fallback 能辨識已出現的 task_id
    const dedupedTaskKeys = new Set();
    const dedupedBase = [];
    for (const row of baseRows) {
      if (row.kind === 'task' && row.raw?.task_id != null && row.projectId != null) {
        const k = `${String(row.projectId).toLowerCase()}|${String(row.raw.task_id).toLowerCase()}`;
        if (dedupedTaskKeys.has(k)) continue;
        dedupedTaskKeys.add(k);
      }
      dedupedBase.push(row);
    }

    const shownTaskIds = new Set(
      dedupedBase
        .filter((r) => r.kind === 'task' && r.raw?.task_id)
        .map((r) => String(r.raw.task_id).toLowerCase())
    );

    const extra = [];
    for (const t of viewerTasks) {
      if (!viewerTaskEligibleForTodayOverview(t, viewerId, today)) continue;
      if (shownTaskIds.has(String(t.id).toLowerCase())) continue;

      const endForDelta = toYmd(t.end_date);
      const remaining = endForDelta ? businessDaysDelta(today, endForDelta) : null;
      const remainingAbs = remaining == null ? null : Math.abs(remaining);
      const remainingWord = remaining == null ? '—' : remaining >= 0 ? '剩餘' : '逾期';
      const tone =
        remaining == null
          ? 'text-slate-500'
          : remaining < 0
            ? 'text-rose-600'
            : remaining <= 1
              ? 'text-amber-700'
              : 'text-slate-600';

      extra.push({
        key: `task-fallback-${t.id}`,
        kind: 'task',
        projectId: t.project_id || null,
        href: t.project_id ? `/projects/${t.project_id}` : '/tasks',
        title: t.name || '（未命名任務）',
        subtitle: '',
        accentColor: t.project_color || '#5b6f9a',
        badge: t.status || '—',
        progressPct: allocationProgressPct(t.start_date, t.end_date, today),
        remainingTone: tone,
        remainingWord,
        remainingAbs,
        raw: {
          id: `fallback-${t.id}`,
          task_id: t.id,
          team_member_id: viewerId,
          project_id: t.project_id,
          task_name: t.name,
          project_name: t.project_name,
          project_color: t.project_color,
          task_status: t.status,
          start_date: t.start_date,
          end_date: t.end_date,
          task_start_date: t.start_date,
          task_end_date: t.end_date,
          notes: null,
        },
      });
    }

    const combined = [...dedupedBase, ...extra];
    return combined.filter((row) => {
      if (row.kind !== 'task') return true;
      return memberIdEquals(row.raw?.team_member_id, viewerId);
    });
  }, [mergedForViewer, viewerTasks, todayYmd, viewerId]);

  /** 今日提醒列＋個人待辦所屬專案 */
  const viewerProjectSummaries = useMemo(() => {
    if (!viewerId) return [];
    const ids = new Set();
    const taskRowsToday = todayTaskRows.filter((r) => r.projectId);
    for (const row of taskRowsToday) {
      ids.add(String(row.projectId));
    }
    for (const t of personalTasks) {
      if (t.project_id) ids.add(String(t.project_id));
    }

    const list = [];
    for (const id of ids) {
      const full = projects.find((x) => String(x.id) === id);
      if (full && isClosedProjectStatus(full.status)) continue;
      const fromTask = taskRowsToday.find((r) => String(r.projectId) === id);
      const fromPerson = personalTasks.find((t) => String(t.project_id) === id);
      const rawFb = fromTask?.raw;

      if (full) {
        list.push({
          id: full.id,
          name: full.name,
          color: full.color || '#5b6f9a',
          end_date: full.end_date,
          status: full.status,
          client_name: full.client_name,
        });
      } else if (rawFb?.project_id) {
        list.push({
          id: rawFb.project_id,
          name: rawFb.project_name || '專案',
          color: rawFb.project_color || '#5b6f9a',
          end_date: null,
          status: 'planning',
          client_name: null,
        });
      } else if (fromPerson) {
        list.push({
          id: fromPerson.project_id,
          name: fromPerson.project_name || '專案',
          color: fromPerson.project_color || '#5b6f9a',
          end_date: null,
          status: 'planning',
          client_name: null,
        });
      }
    }
    list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return list;
  }, [viewerId, todayTaskRows, personalTasks, projects]);

  const todayTaskCount = todayTaskRows.length;
  const projectCount = viewerProjectSummaries.length;
  const todayCountsLoading = !!viewerId && (viewerTasksLoading || personalTasksLoading);

  useEffect(() => {
    if (loading || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('focus') === 'schedule' || window.location.hash === '#schedule') {
      requestAnimationFrame(() => {
        document.getElementById('schedule')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [loading]);

  const openProjects = projects.filter((p) => !isClosedProjectStatus(p.status));
  const upcoming = openProjects
    .filter((p) => toYmd(p.end_date) && toYmd(p.end_date) >= todayYmd)
    .sort((a, b) => String(toYmd(a.end_date)).localeCompare(String(toYmd(b.end_date))))
    .slice(0, 5);
  const overdueProjects = openProjects.filter((p) => toYmd(p.end_date) && toYmd(p.end_date) < todayYmd);
  const in14 = toYmd(addDays(new Date(), 14).toISOString());
  const dueSoonCount = upcoming.filter((p) => toYmd(p.end_date) <= in14).length;
  const viewer = members.find((m) => memberIdEquals(m.id, viewerId));
  const hour = now.getHours();
  const greet = hour < 11 ? '早安' : hour < 18 ? '午安' : '晚安';

  const hasTodayWork =
    viewerProjectSummaries.length > 0 || personalTasks.some((t) => t.project_id && !t.done_at);

  if (loading) return <LoadingScreen />;

  return (
    <div className="flex w-full min-w-0 flex-col animate-fade-in">
      {/* 舞台：一束光、今天的日期；左邊是現況，右邊是浮在上面的日常任務。
          出血到畫面右上；裡面的文字和下面內容對齊同一條左邊線。 */}
      <section className="stage-night -mx-4 -mt-5 md:-ml-6 md:-mr-10 md:-mt-8">
        <LightStage />
        <div className="grid gap-x-8 gap-y-7 px-5 pb-5 pt-7 md:px-6 md:pb-6 md:pt-8 lg:min-h-[500px] lg:grid-cols-[minmax(230px,3fr)_minmax(0,5fr)_minmax(340px,4fr)]">
          <CompanyLogo variant="full" size={20} className="sm:hidden" />
          <div className="relative flex min-w-0 flex-col">
            <p aria-hidden className="stage-num absolute right-0 top-1 lg:hidden">
              {dayNum}
            </p>
            <p className="text-[13px] font-medium text-[var(--mist)]">
              {monthLabel}
              {dayNum}日 {weekdayLabel}
            </p>
            <h1 className="mt-3 text-[40px] font-medium leading-[1.08] tracking-[-0.045em] md:text-[52px]">
              {greet}
              {viewer?.name ? (
                <span className="block max-w-[calc(100%-150px)] truncate text-[var(--mist)] lg:max-w-none" title={viewer.name}>
                  {viewer.name}
                </span>
              ) : null}
            </h1>
            {isAdmin && members.length > 0 && (
              <label className="mt-4 flex items-center gap-2 text-[12px] text-[var(--mist)]">
                <span>以誰的角度看</span>
                <select
                  value={viewerId ? String(viewerId) : ''}
                  onChange={(e) => setViewerId(String(e.target.value))}
                  className="h-8 max-w-[150px] px-2.5 text-[12px]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <dl className="mt-8 lg:mt-auto lg:pt-8">
              <Stat
                label="今天要做"
                value={
                  todayCountsLoading
                    ? '…'
                    : todayTaskCount +
                      personalTasks.filter(
                        (t) => !t.done_at && (!t.due_date || String(t.due_date).slice(0, 10) <= todayYmd)
                      ).length
                }
                href="/tasks"
              />
              <Stat label="進行中的案子" value={openProjects.length} href="/projects" />
              <Stat
                label={overdueProjects.length ? '過了交件日' : '兩週內交件'}
                value={overdueProjects.length || dueSoonCount}
                href="/projects"
                bad={overdueProjects.length > 0}
              />
            </dl>
          </div>

          <p aria-hidden className="stage-num hidden justify-self-center pt-2 lg:block">
            {dayNum}
          </p>

          <DailyTasksCard
            surface="glass-night"
            className="min-w-0"
            memberId={viewerId}
            projects={projects}
            limit={5}
          />
        </div>
      </section>

      <section id="schedule" className="mt-10 scroll-mt-6 md:mt-12">
        <SchedulePanel title="所有專案時程" embedded lookOnly />
      </section>

      <HangingSection title={overdueProjects.length ? '逾期與即將交件' : '即將交件'} href="/projects" linkLabel="全部專案">
        {upcoming.length === 0 && overdueProjects.length === 0 ? (
          <p className="py-4 text-[15px] text-[var(--mist)]">接下來沒有排定的交件日。</p>
        ) : (
          <ul className="row-list">
            {[...overdueProjects, ...upcoming].map((p) => (
              <DeadlineRow key={p.id} p={p} todayYmd={todayYmd} />
            ))}
          </ul>
        )}
      </HangingSection>

      {hasTodayWork ? (
        <HangingSection title="今天先看這幾件" href="/tasks" linkLabel="全部任務">
          <DashboardProjectWidget
            key={viewerId || 'none'}
            viewerId={viewerId}
            projects={viewerProjectSummaries}
            todayAssignments={todayTaskRows}
            personalTasks={personalTasks}
            compact={isMobileLayout}
            hideTitle
          />
        </HangingSection>
      ) : null}
    </div>
  );
}

/** 標題掛在左邊窄欄，內容在右邊寬欄，不用卡片框起來。 */
function HangingSection({ title, href, linkLabel, children }) {
  return (
    <section className="mt-14 grid grid-cols-12 gap-x-8 gap-y-3 md:mt-16">
      <header className="col-span-12 flex items-baseline justify-between lg:col-span-4 lg:flex-col lg:justify-start lg:gap-2">
        <h2 className="section-title">{title}</h2>
        <Link href={href} className="text-[13px] text-[var(--mist)] hover:text-[var(--ink)]">
          {linkLabel} →
        </Link>
      </header>
      <div className="col-span-12 border-t border-[var(--ink)] lg:col-span-8">{children}</div>
    </section>
  );
}

function Stat({ label, value, href, bad }) {
  return (
    <div className="border-t border-[var(--line)]">
      <Link href={href} className="group flex items-baseline justify-between gap-3 py-2.5">
        <dt className="text-[14px] text-[var(--ink-soft)] group-hover:text-[var(--ink)]">{label}</dt>
        <dd className={`display-num text-[28px] ${bad ? 'text-[var(--bad)]' : 'text-[var(--ink)]'}`}>{value}</dd>
      </Link>
    </div>
  );
}

function DeadlineRow({ p, todayYmd }) {
  const end = toYmd(p.end_date);
  const days = differenceInCalendarDays(parseISO(end), parseISO(todayYmd));
  const label = days < 0 ? `逾期 ${-days} 天` : days === 0 ? '今天' : `${days} 天後`;
  const tone = days < 0 ? 'text-[var(--bad)]' : days <= 7 ? 'text-[var(--accent-ink)]' : 'text-[var(--mist)]';
  const [y, m, d] = end.split('-');
  const sameYear = y === todayYmd.slice(0, 4);
  const amount = days === 0 ? '今天' : Math.abs(days);
  return (
    <li>
      <Link href={`/projects/${p.id}`} className="group flex items-center gap-4 py-4">
        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p.color || 'var(--mist)' }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-medium tracking-[-0.02em] underline-offset-4 group-hover:underline" title={p.name}>
            {p.name}
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-[var(--mist)]">
            {p.client_name || '無客戶'} · {sameYear ? '' : `${y}/`}
            {Number(m)}/{Number(d)} 交件
          </span>
        </span>
        <span className={`flex shrink-0 items-baseline gap-1.5 ${tone}`} aria-label={label}>
          {days < 0 ? <span className="text-[13px]">逾期</span> : null}
          <span className="display-num text-[28px]">{amount}</span>
          {days !== 0 ? <span className="text-[13px]">{days > 0 ? '天後' : '天'}</span> : null}
        </span>
      </Link>
    </li>
  );
}

function LoadingScreen() {
  return (
    <div className="min-h-[360px] flex items-center justify-center">
      <div className="text-center">
        <div className="w-7 h-7 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm text-[var(--mist)]">載入中…</p>
      </div>
    </div>
  );
}
