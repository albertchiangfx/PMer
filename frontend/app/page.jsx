'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
import SchedulePanel from '../components/SchedulePanel';
import { SCHEDULE_DATA_CHANGED_EVENT } from '../lib/dashboard-sync';
import { useIsMobileLayout } from '../lib/use-mobile-layout';
import { pageFrameClass, pageFrameHeaderClass } from '../lib/page-layout';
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

  if (loading) return <LoadingScreen />;

  return (
    <div className={pageFrameClass}>
      <div className="bento">
        {/* Hero：日期 + 三個數字（彩色玻璃，一頁只有這一張） */}
        <section className="glass-deep col-span-12 lg:col-span-7 lg:row-span-2 p-5 md:p-7 flex flex-col">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">{weekdayLabel}</p>
              <h1 className="mt-3 text-[28px] md:text-[34px] font-semibold leading-tight tracking-[-0.03em]">
                {greet}{viewer?.name ? `，${viewer.name}` : ''}
              </h1>
            </div>
            <div className="text-right select-none -mt-1" aria-label={`${monthLabel}${dayNum}日`}>
              <p className="eyebrow">{monthLabel}</p>
              <p className="display-num text-[64px] md:text-[88px] text-[var(--ink)]">
                {dayNum}
              </p>
            </div>
          </div>

          <dl className="mt-auto pt-8 grid grid-cols-3 gap-4 md:gap-8">
            <Stat label="今天要做" value={todayCountsLoading ? '…' : todayTaskCount + personalTasks.filter((t) => !t.done_at && (!t.due_date || String(t.due_date).slice(0, 10) <= todayYmd)).length} />
            <Stat label="進行中的案子" value={openProjects.length} href="/projects" />
            <Stat
              label={overdueProjects.length ? '專案已逾期' : '兩週內交件'}
              href="/projects"
              value={overdueProjects.length || dueSoonCount}
              tone={overdueProjects.length ? 'bad' : undefined}
            />
          </dl>

          {isAdmin && members.length > 0 && (
            <label className="mt-6 flex items-center gap-2 text-[12px] text-[var(--mist)]">
              <span>以誰的角度看</span>
              <select
                value={viewerId ? String(viewerId) : ''}
                onChange={(e) => setViewerId(String(e.target.value))}
                className="h-8 px-2.5 text-[12px] bg-white/60"
              >
                {members.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>

        {/* 右側：日常任務（跨兩列，與 hero 等高） */}
        <DailyTasksCard
          className="col-span-12 lg:col-span-5 lg:row-span-2"
          memberId={viewerId}
          projects={projects}
          limit={6}
        />

        {/* 全寬：所有案子一條時間軸 */}
        <section id="schedule" className="col-span-12 scroll-mt-6">
          <SchedulePanel title="所有專案時程" embedded lookOnly />
        </section>

        {/* 今天先看（偏寬）＋ 即將交件（窄） */}
        <div className="glass col-span-12 lg:col-span-7 p-5 md:p-6 self-start">
          <DashboardProjectWidget
            key={viewerId || 'none'}
            viewerId={viewerId}
            projects={viewerProjectSummaries}
            todayAssignments={todayTaskRows}
            personalTasks={personalTasks}
            compact={isMobileLayout}
          />
        </div>

        <section className="glass col-span-12 lg:col-span-5 p-5 md:p-6 self-start">
          <header className="flex items-baseline justify-between">
            <h2 className="text-[17px] font-semibold">即將交件</h2>
            <a href="/projects" className="text-[13px] text-[var(--mist)] hover:text-[var(--ink)]">全部 →</a>
          </header>
          {overdueProjects.length > 0 && (
            <ul className="mt-3 row-list">
              {overdueProjects.map((p) => (
                <DeadlineRow key={p.id} p={p} todayYmd={todayYmd} />
              ))}
            </ul>
          )}
          {upcoming.length === 0 && overdueProjects.length === 0 ? (
            <p className="mt-6 mb-2 text-[14px] text-[var(--mist)]">接下來沒有排定的交件日。</p>
          ) : (
            <ul className="mt-3 row-list">
              {upcoming.map((p) => (
                <DeadlineRow key={p.id} p={p} todayYmd={todayYmd} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value, href, tone }) {
  const body = (
    <>
      <dt className="text-[12px] md:text-[13px] text-[var(--mist)]">{label}</dt>
      <dd
        className="display-num mt-1.5 flex items-baseline gap-2 text-[28px] md:text-[32px] text-[var(--ink)]"
      >
        {value}
        {tone === 'bad' && Number(value) > 0 ? (
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] font-medium tracking-normal text-[var(--ink-soft)]">
            要處理
          </span>
        ) : null}
      </dd>
    </>
  );
  return href ? (
    <a href={href} className="block rounded-xl -m-2 p-2 hover:bg-white/40 transition-colors">
      {body}
    </a>
  ) : (
    <div>{body}</div>
  );
}

function DeadlineRow({ p, todayYmd }) {
  const end = toYmd(p.end_date);
  const days = differenceInCalendarDays(parseISO(end), parseISO(todayYmd));
  const label = days < 0 ? `逾期 ${-days} 天` : days === 0 ? '今天' : `${days} 天後`;
  const tone = days < 0 ? 'text-[var(--bad)]' : days <= 7 ? 'text-[var(--accent-ink)]' : 'text-[var(--mist)]';
  const [y, m, d] = end.split('-');
  const sameYear = y === todayYmd.slice(0, 4);
  return (
    <li>
      <a href={`/projects/${p.id}`} className="flex items-center gap-3 py-3 -mx-2 px-2 rounded-xl row-hover">
        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: p.color || 'var(--mist)' }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-medium">{p.name}</span>
          <span className="block truncate text-[12px] text-[var(--mist)]">{p.client_name || '無客戶'} · {sameYear ? '' : `${y}/`}{Number(m)}/{Number(d)}</span>
        </span>
        <span className={`text-[12px] font-semibold tabular shrink-0 ${tone}`}>{label}</span>
      </a>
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
