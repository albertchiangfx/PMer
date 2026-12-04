'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { api } from '../../lib/api';
import {
  fmtCurrency,
  fmt,
  resolveProjectDisplayStatus,
} from '../../lib/utils';
import BackToDashboard from '../../components/BackToDashboard';
import {
  MILESTONE_DATA_CHANGED_EVENT,
  notifyMilestoneDataChanged,
  notifyScheduleDataChanged,
} from '../../lib/dashboard-sync';
import {
  pageFrameClass,
  pageFrameHeaderClass,
  pageFrameScrollInsetClass,
} from '../../lib/page-layout';
import {
  filterAndSortProjects,
  PROJECT_SORT_OPTIONS,
} from '../../lib/project-list-sort';
import { matchSearchHaystack } from '../../lib/search-match';

const listCtlClass =
  'h-8 min-h-8 py-0 px-2.5 text-xs sm:text-sm leading-8 bg-white border border-gray-200 rounded-lg shadow-apple-sm focus:outline-none focus:ring-2 focus:ring-[var(--ember)]';

const HIDDEN_STATUS_KEY = 'sp.projects.hiddenStatuses';
const STATUS_CHIP_ORDER = ['規劃中', '進行中', '製作中', '收尾中', '暫停', '已完成', '已取消'];

function projectStatusLabel(project, listsByLc, summaryByLc) {
  const idLc = String(project.id).toLowerCase();
  const list = listsByLc[idLc] || [];
  const sum = summaryByLc[idLc];
  const fromList = list.length > 0;
  const total = fromList ? list.length : Number(sum?.total) || 0;
  const completed = fromList
    ? list.filter((m) => m.completed).length
    : Number(sum?.completed) || 0;
  return resolveProjectDisplayStatus(project.status, completed, total).label;
}
import ProjectFormModal, {
  defaultProjectForm,
  projectFormToPayload,
  projectToForm,
} from '../../components/ProjectFormModal';

function useIsAdminUser() {
  const [v, setV] = useState(false);
  useEffect(() => {
    api.me().then((m) => setV(m?.role === 'admin')).catch(() => setV(false));
  }, []);
  return v;
}

export default function ProjectsPage() {
  const isAdminUser = useIsAdminUser();
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null); // null | 'create' | {project}
  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = useState('end_date');
  const [sortDir, setSortDir] = useState('desc');
  const [hiddenStatuses, setHiddenStatuses] = useState(() => new Set());
  const [form, setForm] = useState(defaultProjectForm());
  const [loadError, setLoadError] = useState(null);
  const [saveBusy, setSaveBusy] = useState(false);

  const projectIds = useMemo(() => projects.map((p) => p.id).filter(Boolean), [projects]);
  const idsSortedKey = projectIds.length ? [...projectIds].sort().join('|') : null;
  const { data: msSummary = {}, mutate: mutateMsSum } = useSWR(
    idsSortedKey ? ['projects-page', 'ms-sum', idsSortedKey] : null,
    () => api.getMilestoneSummaryByProjects(projectIds)
  );
  const { data: msLists = {}, mutate: mutateMsLists } = useSWR(
    idsSortedKey ? ['projects-page', 'ms-lists', idsSortedKey] : null,
    () => api.getProjectMilestonesByProjects(projectIds)
  );

  useEffect(() => {
    const fn = () => {
      // Revalidate without clearing cache (passing undefined as data caused full-page flash).
      mutateMsSum();
      mutateMsLists();
    };
    window.addEventListener(MILESTONE_DATA_CHANGED_EVENT, fn);
    return () => window.removeEventListener(MILESTONE_DATA_CHANGED_EVENT, fn);
  }, [mutateMsSum, mutateMsLists]);

  const summaryByLc = useMemo(() => {
    const o = {};
    for (const [k, v] of Object.entries(msSummary)) o[String(k).toLowerCase()] = v;
    return o;
  }, [msSummary]);
  const listsByLc = useMemo(() => {
    const o = {};
    for (const [k, v] of Object.entries(msLists))
      o[String(k).toLowerCase()] = Array.isArray(v) ? v : [];
    return o;
  }, [msLists]);

  const refreshMilestones = useCallback(async () => {
    await Promise.all([mutateMsSum(), mutateMsLists()]);
  }, [mutateMsSum, mutateMsLists]);

  const applyOptimisticMilestone = useCallback(
    (projectId, milestoneId, completed) => {
      const pidLc = String(projectId).toLowerCase();
      mutateMsLists(
        (curr) => {
          if (!curr || typeof curr !== 'object') return curr;
          const next = { ...curr };
          for (const [k, list] of Object.entries(next)) {
            if (!Array.isArray(list)) continue;
            if (String(k).toLowerCase() !== pidLc) continue;
            next[k] = list.map((m) =>
              String(m.id) === String(milestoneId) ? { ...m, completed: !!completed } : m
            );
          }
          return next;
        },
        { revalidate: false }
      );
      mutateMsSum(
        (curr) => {
          if (!curr || typeof curr !== 'object') return curr;
          const next = { ...curr };
          for (const [k, sum] of Object.entries(next)) {
            if (String(k).toLowerCase() !== pidLc || !sum) continue;
            const list = listsByLc[pidLc] || [];
            const total = Number(sum.total) || list.length || 0;
            let done = Number(sum.completed) || 0;
            const prev = list.find((m) => String(m.id) === String(milestoneId));
            const was = !!prev?.completed;
            if (was === !!completed) break;
            done += completed ? 1 : -1;
            next[k] = { ...sum, total, completed: Math.max(0, Math.min(total, done)) };
          }
          return next;
        },
        { revalidate: false }
      );
    },
    [mutateMsLists, mutateMsSum, listsByLc]
  );

  const load = useCallback(async ({ soft = false } = {}) => {
    setLoadError(null);
    if (!soft) setLoading(true);
    try {
      const [p, c] = await Promise.all([api.getProjects(), api.getClients().catch(() => [])]);
      setProjects(Array.isArray(p) ? p : []);
      setClients(Array.isArray(c) ? c : []);
    } catch (e) {
      console.error(e);
      setLoadError(e?.message || '無法載入專案或客戶資料');
      if (!soft) {
        setProjects([]);
        setClients([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(HIDDEN_STATUS_KEY) || '[]');
      if (Array.isArray(raw)) {
        setHiddenStatuses(new Set(raw.filter((s) => typeof s === 'string' && s)));
      }
    } catch {
      // 讀不到就全部顯示
    }
  }, []);

  const rememberHidden = (next) => {
    setHiddenStatuses(next);
    try {
      localStorage.setItem(HIDDEN_STATUS_KEY, JSON.stringify([...next]));
    } catch {
      // 記不住就只在這次畫面生效
    }
  };

  const toggleStatus = (label) => {
    const next = new Set(hiddenStatuses);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    rememberHidden(next);
  };

  const openCreate = () => {
    setForm(defaultProjectForm());
    setModal('create');
  };
  const openEdit = (p) => {
    setForm(projectToForm(p));
    setModal(p);
  };

  const save = async (e) => {
    e.preventDefault();
    const data = projectFormToPayload(form);
    try {
      setSaveBusy(true);
      if (modal === 'create') {
        const created = await api.createProject(data);
        if (form.milestone_template) {
          try {
            await api.bootstrapProjectMilestones({
              project_id: created.id,
              template: form.milestone_template,
            });
          } catch (err) {
            console.error(err);
          }
        }
      } else await api.updateProject(modal.id, data);
      setModal(null);
      await load({ soft: true });
      notifyScheduleDataChanged();
    } catch (err) {
      console.error(err);
      alert(err?.message || String(err));
    } finally {
      setSaveBusy(false);
    }
  };

  const del = async (p) => {
    if (!confirm(`刪除「${p.name}」？此操作無法撤銷。`)) return;
    try {
      await api.deleteProject(p.id);
      setModal(null);
      void load({ soft: true });
    } catch (err) {
      alert(err?.message || String(err));
    }
  };

  const statusCounts = useMemo(() => {
    const counts = new Map();
    for (const p of projects) {
      const label = projectStatusLabel(p, listsByLc, summaryByLc);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return counts;
  }, [projects, listsByLc, summaryByLc]);

  const statusChips = useMemo(() => {
    const known = STATUS_CHIP_ORDER.filter((label) => (statusCounts.get(label) || 0) > 0);
    const extra = [...statusCounts.keys()].filter(
      (label) => label && label !== '—' && !STATUS_CHIP_ORDER.includes(label)
    );
    return [...known, ...extra].map((label) => ({
      label,
      count: statusCounts.get(label) || 0,
    }));
  }, [statusCounts]);

  const filtered = useMemo(() => {
    const q = filter.trim();
    const searched = q
      ? projects.filter((p) =>
          matchSearchHaystack([p.name, p.client_name].filter(Boolean).join(' '), q)
        )
      : projects;
    const visible = hiddenStatuses.size
      ? searched.filter(
          (p) => !hiddenStatuses.has(projectStatusLabel(p, listsByLc, summaryByLc))
        )
      : searched;
    return filterAndSortProjects(visible, { sortBy, sortDir });
  }, [projects, filter, sortBy, sortDir, hiddenStatuses, listsByLc, summaryByLc]);

  return (
    <div className={pageFrameClass}>
      <div className={pageFrameHeaderClass}>
      <BackToDashboard className="mb-2 md:mb-4" />
      <div className="flex items-center justify-between mb-4 md:mb-6 gap-3">
        <div className="min-w-0">
          <h1 className="text-xl md:text-3xl font-bold text-gray-900 tracking-tight">專案</h1>
          <p className="text-gray-400 mt-0.5 md:mt-1 text-xs md:text-sm">
            {loading && projects.length === 0
              ? '\u00a0'
              : filtered.length === projects.length
                ? `${projects.length} 個專案`
                : `顯示 ${filtered.length} 個，共 ${projects.length} 個`}
          </p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 bg-[var(--ink)] hover:opacity-90 text-white text-sm font-medium px-4 py-2.5 rounded-apple shadow-apple-sm transition-colors"
        >
          <span>＋</span> 新增專案
        </button>
      </div>

      {loadError && (
        <div className="mb-6 rounded-apple-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0">{loadError}</span>
          <button
            type="button"
            onClick={() => {
              void load();
            }}
            className="shrink-0 px-3 py-1.5 rounded-apple bg-white border border-rose-200 text-rose-900 font-medium text-xs hover:bg-rose-100"
          >
            重試
          </button>
        </div>
      )}

      <div className="pb-0.5 flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-2 sm:items-center">
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="搜尋專案或客戶…"
          aria-label="搜尋專案或客戶"
          className={`w-full sm:max-w-xs ${listCtlClass}`}
        />
        <div className="flex items-center gap-1.5 w-full sm:w-auto min-w-0">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className={`flex-1 min-w-0 sm:flex-none sm:w-[7.5rem] ${listCtlClass}`}
            aria-label="排序欄位"
          >
            {PROJECT_SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            className={`shrink-0 w-8 flex items-center justify-center font-medium text-gray-600 hover:bg-gray-50 ${listCtlClass}`}
            title={sortDir === 'desc' ? '由新到舊／Z→A' : '由舊到新／A→Z'}
            aria-label={sortDir === 'desc' ? '排序：遞減' : '排序：遞增'}
          >
            {sortDir === 'desc' ? '↓' : '↑'}
          </button>
        </div>
      </div>
      {statusChips.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1" role="group" aria-label="顯示哪些狀態">
          {statusChips.map((chip) => {
            const on = !hiddenStatuses.has(chip.label);
            return (
              <button
                key={chip.label}
                type="button"
                aria-pressed={on}
                onClick={() => toggleStatus(chip.label)}
                className={`inline-flex items-baseline gap-1 h-7 text-[13px] font-medium border-b-2 transition-colors ${
                  on
                    ? 'text-[var(--ink)] border-[var(--ember)]'
                    : 'text-[var(--mist)] border-transparent hover:text-[var(--ink)]'
                }`}
              >
                {chip.label}
                <span className={`tabular-nums text-[12px] ${on ? 'text-[var(--ink-soft)]' : ''}`}>
                  {chip.count}
                </span>
              </button>
            );
          })}
          {hiddenStatuses.size > 0 && (
            <button
              type="button"
              onClick={() => rememberHidden(new Set())}
              className="h-7 text-[12px] text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              全部顯示
            </button>
          )}
        </div>
      )}
      </div>

      <div className={pageFrameScrollInsetClass}>
      {loading && projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-20">
          <div className="w-8 h-8 border-2 border-[var(--ember)] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500">載入中…</p>
        </div>
      ) : (
        <div className="surface px-4 md:px-7">
          {filtered.map((p) => {
            const idLc = String(p.id).toLowerCase();
            return (
              <ProjectRow
                key={p.id}
                project={p}
                onEdit={openEdit}
                milestoneSummary={summaryByLc[idLc]}
                milestones={listsByLc[idLc] || []}
                onOptimisticMilestone={applyOptimisticMilestone}
                onMilestonesChanged={refreshMilestones}
              />
            );
          })}
          {filtered.length === 0 && (
            <div className="py-16">
              <p className="text-2xl font-medium tracking-tight text-[var(--ink)]">
                {projects.length === 0
                  ? '還沒有專案'
                  : hiddenStatuses.size > 0
                    ? '這些狀態被關掉了'
                    : '沒有符合的專案'}
              </p>
              {projects.length === 0 ? (
                <button
                  onClick={openCreate}
                  className="mt-4 text-sm text-[var(--ink)] underline decoration-[var(--line)] underline-offset-4"
                >
                  建立第一個專案
                </button>
              ) : hiddenStatuses.size > 0 ? (
                <button
                  type="button"
                  onClick={() => rememberHidden(new Set())}
                  className="mt-4 text-sm font-medium text-[var(--ink)]"
                >
                  全部顯示
                </button>
              ) : null}
            </div>
          )}
        </div>
      )}
      </div>

      {modal && (
        <ProjectFormModal
          title={modal === 'create' ? '新增專案' : '編輯專案'}
          mode={modal === 'create' ? 'create' : 'edit'}
          form={form}
          setForm={setForm}
          clients={clients}
          saveBusy={saveBusy}
          onClose={() => setModal(null)}
          onSubmit={save}
          onDelete={isAdminUser && modal && modal !== 'create' ? () => del(modal) : undefined}
        />
      )}

    </div>
  );
}

function ProjectRow({
  project,
  onEdit,
  milestoneSummary,
  milestones = [],
  onOptimisticMilestone,
  onMilestonesChanged,
}) {
  const [msBusyId, setMsBusyId] = useState(null);
  const fromList = Array.isArray(milestones) && milestones.length > 0;
  const msTotal = fromList ? milestones.length : milestoneSummary?.total || 0;
  const msCompleted = fromList
    ? milestones.filter((m) => m.completed).length
    : milestoneSummary?.completed || 0;
  const display = resolveProjectDisplayStatus(project.status, msCompleted, msTotal);
  const sortedMs = useMemo(() => {
    return [...milestones].sort((a, b) => {
      const ao = a.sort_order ?? 0;
      const bo = b.sort_order ?? 0;
      if (ao !== bo) return ao - bo;
      return String(a.created_at || '').localeCompare(String(b.created_at || ''));
    });
  }, [milestones]);

  const toggleMilestone = async (ms) => {
    const next = !ms.completed;
    try {
      setMsBusyId(ms.id);
      onOptimisticMilestone?.(project.id, ms.id, next);
      await api.updateProjectMilestone(ms.id, { completed: next });
      notifyMilestoneDataChanged();
      // Soft revalidate in background — cache already updated optimistically.
      void onMilestonesChanged?.();
    } catch (e) {
      // Roll back by revalidating from server.
      await onMilestonesChanged?.();
      alert(e?.message || String(e));
    } finally {
      setMsBusyId(null);
    }
  };

  const meta = [
    project.client_name || '無客戶',
    project.start_date ? `${fmt(project.start_date)} — ${fmt(project.end_date)}` : '時程未排',
    project.budget ? fmtCurrency(project.budget) : null,
    msTotal ? `${msCompleted}/${msTotal}` : null,
    display.label,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <article className="border-b border-[var(--line)] py-3 last:border-b-0">
      <div className="flex items-baseline justify-between gap-4">
        <Link
          href={`/projects/${project.id}`}
          className="min-w-0 text-[15px] font-medium tracking-tight text-[var(--ink)]"
        >
          {project.name}
        </Link>
        <button
          type="button"
          onClick={() => onEdit(project)}
          className="shrink-0 text-[12px] text-[var(--mist)] hover:text-[var(--ink)]"
        >
          編輯
        </button>
      </div>
      <p className="mt-0.5 text-[12px] text-[var(--mist)]">{meta}</p>
      {sortedMs.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {sortedMs.map((ms, i) => {
            const phaseColor = [
              '#b08868',
              '#5b72a0',
              '#5e8a76',
              '#a86a76',
              '#7f72a3',
              '#5a8590',
              '#a07562',
              '#62806a',
            ][i % 8];
            return (
              <label
                key={ms.id}
                className={`inline-flex items-center gap-1.5 text-[13px] cursor-pointer ${
                  msBusyId === ms.id ? 'opacity-60 pointer-events-none' : ''
                } ${ms.completed ? 'opacity-70' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={!!ms.completed}
                  disabled={!!msBusyId}
                  onChange={() => toggleMilestone(ms)}
                  className="rounded border-[var(--line)] text-[var(--ink)] focus:ring-[var(--ink)]"
                  aria-label={`階段 ${ms.label}`}
                />
                <span className="tabular-nums text-[12px] text-[var(--mist)]">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: phaseColor }} aria-hidden />
                <span className={ms.completed ? 'text-[var(--faint)]' : 'text-[var(--ink)]'}>
                  {ms.label}
                </span>
              </label>
            );
          })}
        </div>
      ) : (
        <p className="mt-2 text-[13px] text-[var(--mist)]">還沒有階段。</p>
      )}
    </article>
  );
}

