'use client';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../../lib/api';
import { notifyScheduleDataChanged } from '../../../lib/dashboard-sync';
import { validateIntervalWithinProject } from '../../../lib/projectScheduleBounds';
import { statusLabel, resolveProjectDisplayStatus } from '../../../lib/utils';
import TaskCard from '../../../components/TaskCard';
import Gantt from '../../../components/Gantt';
import ProjectGanttFullscreen from '../../../components/ProjectGanttFullscreen';
import ProjectMilestonesPanel from '../../../components/ProjectMilestonesPanel';
import ProjectMilestoneTimeline from '../../../components/ProjectMilestoneTimeline';
import ProjectPhaseCalendar from '../../../components/ProjectPhaseCalendar';
import { useIsMobileLayout } from '../../../lib/use-mobile-layout';
import { useModalEscape } from '../../../lib/use-modal-escape';
import ModalPortal from '../../../components/ModalPortal';
import ProjectFormModal, {
  defaultProjectForm,
  projectFormToPayload,
  projectToForm,
} from '../../../components/ProjectFormModal';
import ClientHubPanel from '../../../components/ClientHubPanel';
import ClientSchedulePanel from '../../../components/ClientSchedulePanel';
import ProjectBriefRoom from '../../../components/rooms/ProjectBriefRoom';
import {
  pageFrameClass,
  pageFrameHeaderClass,
  pageFrameScrollClass,
} from '../../../lib/page-layout';

const TASK_TYPES = [
  'general',
  'modeling',
  'rigging',
  'animation',
  'rendering',
  'compositing',
  'vfx',
  'audio',
  'review',
];
const PRIORITIES = ['low', 'medium', 'high'];
const TASK_STATUSES = ['todo', 'in-progress', 'review', 'done'];
/** Embedded Gantt and「展開編輯」share the same visible window so expand does not jump. */
const PROJECT_GANTT_RANGE_WEEKS = 12;
const PROJECT_GANTT_PAST_WEEKS = 4;

/** 進專案後的閱讀順序。工作不編號，視覺上比前四個小。 */
const PROJECT_ROOMS = [
  { id: 'overview', n: '1', label: '這案' },
  { id: 'schedule', n: '2', label: '時程' },
  { id: 'plan', n: '3', label: '階段' },
  { id: 'client', n: '4', label: '客戶' },
];

function routeParamId(raw) {
  if (raw == null) return '';
  const v = Array.isArray(raw) ? raw[0] : raw;
  return String(v ?? '').trim();
}

/** 專案／任務表單用的 YYYY-MM-DD（API DATE 或 ISO 字串） */
function sliceProjectYmd(d) {
  if (d == null || d === '') return '';
  return String(d).slice(0, 10);
}

export default function ProjectDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const id = routeParamId(params?.id);
  const router = useRouter();
  const [project, setProject] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [members, setMembers] = useState([]);
  const [projectAllocations, setProjectAllocations] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [taskModal, setTaskModal] = useState(null);
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState(null);
  const [taskForm, setTaskForm] = useState(defaultTaskForm());
  const [allocForm, setAllocForm] = useState(defaultAllocForm());
  const isMobileLayout = useIsMobileLayout();
  /** IA: overview | schedule | plan | client | work（舊 gantt/milestones/tasks/team 會對應過來） */
  const [tab, setTab] = useState('overview');
  const [briefBusy, setBriefBusy] = useState(false);
  /** phases = 階段時間軸；month = 月曆；members = 成員分配 */
  const [scheduleLens, setScheduleLens] = useState('phases');
  const [ganttExpanded, setGanttExpanded] = useState(false);
  const expandGanttBtnRef = useRef(null);
  const [projDropdownOpen, setProjDropdownOpen] = useState(false);
  const projDropdownRef = useRef(null);
  const [clients, setClients] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [msSummary, setMsSummary] = useState(null);
  useEffect(() => {
    if (!id) return;
    api
      .getProjectMilestones(id)
      .then((rows) => {
        const list = Array.isArray(rows) ? rows : [];
        setMsSummary({ total: list.length, completed: list.filter((m) => m.completed).length });
      })
      .catch(() => setMsSummary(null));
  }, [id]);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(defaultProjectForm());
  const [editBusy, setEditBusy] = useState(false);

  function selectTab(next) {
    setTab(next);
    if (!id) return;
    const params = new URLSearchParams(searchParams?.toString() || '');
    params.set('tab', next);
    router.replace(`/projects/${encodeURIComponent(id)}?${params.toString()}`, { scroll: false });
  }

  function normalizeProjectTab(raw) {
    const map = {
      overview: 'overview',
      plan: 'plan',
      milestones: 'plan',
      schedule: 'schedule',
      gantt: 'schedule',
      team: 'schedule',
      client: 'client',
      work: 'work',
      tasks: 'work',
    };
    return map[raw] || null;
  }

  useEffect(() => {
    const qTab = searchParams?.get('tab');
    const normalized = normalizeProjectTab(qTab);
    if (normalized) {
      setTab(normalized);
      return;
    }
    setTab('overview');
  }, [id, searchParams]);

  const visibleTab = tab === 'client' && !isAdmin ? 'overview' : tab;

  useEffect(() => {
    if (visibleTab !== 'schedule' || isMobileLayout) setGanttExpanded(false);
  }, [visibleTab, isMobileLayout]);

  function defaultTaskForm() {
    return {
      name: '',
      description: '',
      task_type: 'general',
      status: 'todo',
      priority: 'medium',
      start_date: '',
      end_date: '',
      team_member_id: '',
    };
  }
  function defaultAllocForm() {
    return { member_id: '', start_date: '', end_date: '', notes: '' };
  }

  const projectBoundsYmd = useMemo(
    () => ({
      start: sliceProjectYmd(project?.start_date),
      end: sliceProjectYmd(project?.end_date),
    }),
    [project?.start_date, project?.end_date]
  );
  const scheduleBoundaryForAllocation = useCallback(
    () =>
      projectBoundsYmd.start && projectBoundsYmd.end
        ? { start: projectBoundsYmd.start, end: projectBoundsYmd.end }
        : null,
    [projectBoundsYmd.start, projectBoundsYmd.end]
  );

  const load = useCallback(async () => {
    if (!id) return;
    const [proj, taskList, memberList, allocs, projList, clientList, me] = await Promise.all([
      api.getProject(id),
      api.getTasks({ project_id: id }),
      api.getTeamMembers(),
      api.getProjectAllocations(id),
      api.getProjects(),
      api.getClients().catch(() => []),
      api.me().catch(() => null),
    ]);
    setProject(proj);
    setTasks(taskList);
    setMembers(memberList);
    setProjectAllocations(allocs);
    setAllProjects(projList);
    setClients(Array.isArray(clientList) ? clientList : []);
    setIsAdmin(me?.role === 'admin');
  }, [id]);

  const openEditProject = () => {
    if (!project) return;
    setEditForm(projectToForm(project));
    setEditOpen(true);
  };

  const saveBrief = async ({ goal, description }) => {
    if (!id || !project) return;
    const form = {
      ...projectToForm(project),
      name: project.name || '',
      client_id: project.client_id || '',
      budget: project.budget ?? '',
      status: project.status || 'planning',
      start_date: sliceProjectYmd(project.start_date),
      end_date: sliceProjectYmd(project.end_date),
      color: project.color || '#5b6f9a',
      goal: goal ?? '',
      description: description ?? '',
    };
    try {
      setBriefBusy(true);
      await api.updateProject(id, projectFormToPayload(form));
      await load();
      notifyScheduleDataChanged();
    } catch (err) {
      alert(err?.message || String(err));
      throw err;
    } finally {
      setBriefBusy(false);
    }
  };

  const saveProjectEdit = async (e) => {
    e.preventDefault();
    if (!id) return;
    try {
      setEditBusy(true);
      await api.updateProject(id, projectFormToPayload(editForm));
      setEditOpen(false);
      await load();
      notifyScheduleDataChanged();
    } catch (err) {
      alert(err?.message || String(err));
    } finally {
      setEditBusy(false);
    }
  };

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    load()
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, id]);

  useEffect(() => {
    const syncHash = () => {
      if (typeof window === 'undefined') return;
      const h = window.location.hash;
      if (h === '#milestones') setTab('plan');
      else if (h === '#tasks') setTab('work');
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  // Close dropdown when clicking outside.
  useEffect(() => {
    if (!projDropdownOpen) return;
    const onDocClick = (e) => {
      if (projDropdownRef.current && !projDropdownRef.current.contains(e.target)) {
        setProjDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [projDropdownOpen]);

  const saveTask = async (e) => {
    e.preventDefault();
    const data = { ...taskForm, project_id: id };
    const memberId = taskForm.team_member_id || '';
    if (memberId && (!taskForm.start_date || !taskForm.end_date)) {
      alert('已指派成員時，請填寫開始／結束日期');
      return;
    }
    if (
      projectBoundsYmd.start &&
      projectBoundsYmd.end &&
      taskForm.start_date &&
      taskForm.end_date
    ) {
      const v = validateIntervalWithinProject(
        taskForm.start_date,
        taskForm.end_date,
        projectBoundsYmd.start,
        projectBoundsYmd.end
      );
      if (!v.ok) {
        alert(v.message);
        return;
      }
    }

    try {
      let saved;
      if (taskModal === 'create') saved = await api.createTask(data);
      else saved = await api.updateTask(taskModal.id, data);

      // Optional: create a legacy task allocation row for assignee (used by TaskCard and task schedule).
      if (taskModal === 'create' && memberId) {
        try {
          await api.createTimeAllocation({
            task_id: saved.id,
            team_member_id: memberId,
            start_date: taskForm.start_date,
            end_date: taskForm.end_date,
            allocated_days: 1,
            allocated_hours: 8,
          });
        } catch (err) {
          alert(err.message || '指派失敗');
          return;
        }
      }
      setTaskModal(null);
      await load();
      notifyScheduleDataChanged();
    } catch (err) {
      alert(err.message || '任務儲存失敗');
    }
  };

  const delTask = async (t) => {
    if (!confirm(`刪除任務「${t.name}」？`)) return;
    try {
      await api.deleteTask(t.id);
      setTaskModal(null);
      await load();
      notifyScheduleDataChanged();
    } catch (err) {
      alert(err?.message || String(err));
    }
  };

  const saveProjectAlloc = async (e) => {
    e.preventDefault();
    if (!allocForm.member_id || !allocForm.start_date || !allocForm.end_date) {
      alert('請選擇成員並填寫開始／結束日期');
      return;
    }
    if (projectBoundsYmd.start && projectBoundsYmd.end) {
      const v = validateIntervalWithinProject(
        allocForm.start_date,
        allocForm.end_date,
        projectBoundsYmd.start,
        projectBoundsYmd.end
      );
      if (!v.ok) {
        alert(v.message);
        return;
      }
    }
    try {
      const payload = {
        project_id: id,
        member_id: allocForm.member_id,
        start_date: allocForm.start_date,
        end_date: allocForm.end_date,
        notes: allocForm.notes || undefined,
      };
      const saved = editingAllocation?.id
        ? await api.updateAllocation(editingAllocation.id, payload)
        : await api.createAllocation(payload);
      setAllocModalOpen(false);
      setEditingAllocation(null);
      setAllocForm(defaultAllocForm());
      notifyScheduleDataChanged();
      load();
      if (saved?.conflicts?.length) {
        const names = saved.conflicts
          .map((c) => c.project_name || c.task_name || '另一筆分配')
          .join('、');
        alert(`已存。這段日子和別的案子重疊：${names}`);
      }
    } catch (err) {
      if (err.data?.conflicts?.length) {
        alert(
          `這段日子和別的案子撞期：${err.data.conflicts.map((c) => c.project_name || c.task_name || '另一筆分配').join('、')}`
        );
      } else {
        alert(err.message || '建立失敗');
      }
    }
  };

  const openAllocationEditor = (a) => {
    setEditingAllocation(a);
    setAllocForm({
      member_id: String(a.member_id || a.team_member_id || ''),
      start_date: String(a.start_date || '').slice(0, 10),
      end_date: String(a.end_date || '').slice(0, 10),
      notes: a.notes || '',
    });
    setAllocModalOpen(true);
  };

  const deleteEditingAllocation = async () => {
    if (!editingAllocation?.id) return;
    if (!confirm('刪除這筆時間分配？')) return;
    try {
      await api.deleteAllocation(editingAllocation.id);
      setAllocModalOpen(false);
      setEditingAllocation(null);
      notifyScheduleDataChanged();
      load();
    } catch (err) {
      alert(err.message || '刪除失敗');
    }
  };

  const refreshGantt = useCallback(() => {
    load();
  }, [load]);

  if (!id) return <div className="p-8 text-gray-400">無效的專案網址</div>;
  if (loading)
    return (
      <div className="flex items-center justify-center min-h-[240px]">
        <div className="w-8 h-8 border-2 border-[var(--ember)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  if (!project) return <div className="glass max-w-xl mx-auto mt-16 p-10 text-center text-[15px] text-[var(--mist)]">找不到這個專案，可能已經刪除。</div>;
  const headerStatus = msSummary
    ? resolveProjectDisplayStatus(project.status, msSummary.completed, msSummary.total).label
    : statusLabel(project.status);

  return (
    <div className={pageFrameClass}>
      <div className={pageFrameHeaderClass}>
      {/* Breadcrumb — current project name is a dropdown that lets you switch
          to another project without going back to the projects list. */}
      <div className="flex items-center gap-2 text-sm text-gray-400 mb-3 md:mb-4">
        <Link href="/projects" className="hover:text-gray-600">
          專案
        </Link>
        <span>/</span>
        <div className="relative" ref={projDropdownRef}>
          <button
            type="button"
            onClick={() => setProjDropdownOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-gray-700 font-medium hover:text-[var(--ember)] focus:outline-none"
          >
            <span>{project.name}</span>
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform ${projDropdownOpen ? 'rotate-180' : ''}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          {projDropdownOpen && (
            <div className="absolute left-0 top-full mt-2 z-30 w-72 bg-white rounded-apple-xl shadow-apple-lg ring-1 ring-black/5 py-1.5 max-h-80 overflow-y-auto">
              {allProjects.length === 0 ? (
                <div className="px-3 py-2 text-xs text-gray-400">無其他專案</div>
              ) : (
                allProjects.map((p) => {
                  const isCurrent = p.id === project.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProjDropdownOpen(false);
                        if (!isCurrent) router.push(`/projects/${p.id}`);
                      }}
                      className={`w-full text-left px-3 py-2 text-sm flex items-center gap-2 hover:bg-gray-50 ${isCurrent ? 'bg-orange-50/70' : ''}`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: p.color || '#5b6f9a' }}
                      />
                      <span
                        className={`flex-1 truncate ${isCurrent ? 'text-[var(--ember)] font-semibold' : 'text-gray-700'}`}
                      >
                        {p.name}
                      </span>
                      {p.client_name && (
                        <span className="text-[12px] text-gray-400 truncate max-w-[40%]">
                          {p.client_name}
                        </span>
                      )}
                      {isCurrent && (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-[var(--ember)] shrink-0"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Header（較緊湊約 90%） */}
      <div className="mb-4 border-b border-[var(--line)] pb-4">
        <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 flex-1">
            <p className="eyebrow">
              {project.client_name || '無客戶'} · {headerStatus}
              {project.end_date ? ` · ${String(project.end_date).slice(0, 10).replace(/-/g, '/')} 交件` : ''}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h1 className="text-[32px] md:text-[44px] font-medium tracking-[-0.04em] text-[var(--ink)] leading-[1.1] break-words">
                {project.name}
              </h1>
              <button type="button" onClick={openEditProject} className="btn-glass !min-h-[30px] !px-3 !text-[12px]">
                編輯
              </button>
            </div>
          </div>
        </div>
      </div>

      <ProjectRoomNav tab={visibleTab} onSelect={selectTab} isAdmin={isAdmin} />
      </div>

      <div
        className={`flex flex-col ${
          visibleTab === 'plan' ? 'flex-1 min-h-0 overflow-hidden' : pageFrameScrollClass
        }`}
      >
      {visibleTab === 'overview' && (
        <div className="glass-tint p-6 md:p-10 mt-2">
          <ProjectBriefRoom
            project={project}
            saving={briefBusy}
            onSave={saveBrief}
            onOpenSchedule={() => selectTab('schedule')}
          />
        </div>
      )}

      {visibleTab === 'client' && (
        <div
          id="client-hub"
          className="surface rounded-2xl md:rounded-2xl p-3.5 md:p-6 shadow-apple-sm scroll-mt-24 space-y-6"
        >
          <ClientSchedulePanel projectId={id} project={project} />
          <ClientHubPanel
            projectId={id}
            projectName={project.name}
            projectColor={project.color}
            clientName={project.client_name}
            clientId={project.client_id}
          />
        </div>
      )}

      {visibleTab === 'plan' && (
        <div
          id="milestones"
          className="surface rounded-2xl md:rounded-2xl p-3.5 md:p-6 shadow-apple-sm scroll-mt-24 relative z-[5] isolate flex flex-col flex-1 min-h-0 overflow-hidden"
          style={{ pointerEvents: 'auto' }}
        >
          <div className="shrink-0 flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-gray-900">階段</h2>
            </div>
          </div>
          <ProjectMilestonesPanel projectId={id} projectName={project.name} />
        </div>
      )}

      {visibleTab === 'work' && (
        <div id="tasks" className="scroll-mt-24">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">任務清單</h2>
            <button
              onClick={() => {
                setTaskForm({
                  ...defaultTaskForm(),
                  start_date: sliceProjectYmd(project?.start_date),
                  end_date: sliceProjectYmd(project?.end_date),
                });
                setTaskModal('create');
              }}
              className="text-sm bg-[var(--ink)] hover:opacity-90 text-white px-4 py-2 rounded-apple font-medium transition-colors"
            >
              + 新增任務
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {tasks.map((t) => (
              <div key={t.id}>
                <TaskCard
                  task={t}
                  onEdit={(t) => {
                    setTaskForm({
                      name: t.name,
                      description: t.description || '',
                      task_type: t.task_type,
                      status: t.status,
                      priority: t.priority,
                      start_date: t.start_date || '',
                      end_date: t.end_date || '',
                      team_member_id: '',
                    });
                    setTaskModal(t);
                  }}
                />
              </div>
            ))}
            {tasks.length === 0 && (
              <div className="col-span-3 bg-white rounded-apple-lg shadow-apple p-12 text-center">
                <p className="text-gray-400 text-sm">尚無任務</p>
              </div>
            )}
          </div>
        </div>
      )}

      {visibleTab === 'schedule' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              {[
                ['phases', '時間軸'],
                ['month', '月曆'],
                ['members', '成員'],
              ].map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setScheduleLens(k)}
                  className={`border-b pb-0.5 text-sm ${
                    scheduleLens === k
                      ? 'border-slate-900 font-semibold text-slate-900'
                      : 'border-transparent font-medium text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {scheduleLens === 'members' ? (
              <button
                type="button"
                onClick={() => {
                  setEditingAllocation(null);
                  setAllocForm(defaultAllocForm());
                  setAllocModalOpen(true);
                }}
                className="text-sm bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 rounded-xl font-medium"
              >
                + 新增分配
              </button>
            ) : null}
          </div>

          {scheduleLens === 'phases' ? (
            <ProjectMilestoneTimeline
              projectId={id}
              project={project}
              rangeWeeks={PROJECT_GANTT_RANGE_WEEKS}
              pastWeeks={PROJECT_GANTT_PAST_WEEKS}
              onProjectDatesSaved={() => load()}
            />
          ) : null}
          {scheduleLens === 'month' ? <ProjectPhaseCalendar project={project} /> : null}
          {scheduleLens === 'members' ? (
            isMobileLayout ? (
              <ul className="space-y-2">
                {projectAllocations.length === 0 ? (
                  <li className="rounded-xl bg-white p-6 text-center text-sm text-slate-500">
                    尚無分配。按「新增分配」指定成員與日期。
                  </li>
                ) : (
                  projectAllocations.map((a) => {
                    const member = members.find(
                      (m) => String(m.id) === String(a.member_id || a.team_member_id)
                    );
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => openAllocationEditor(a)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left"
                        >
                          <p className="text-sm font-semibold text-slate-900">{member?.name || '未指定成員'}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {String(a.start_date || '').slice(0, 10) || '—'} → {String(a.end_date || '').slice(0, 10) || '—'}
                          </p>
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            ) : (
              <div className="min-h-[280px]">
                <Gantt
                  embedded
                  members={members}
                  allocations={projectAllocations}
                  onUpdate={load}
                  rangeWeeks={PROJECT_GANTT_RANGE_WEEKS}
                  onBarClick={openAllocationEditor}
                  lockMemberRowOnMove
                  labelColumnTitle="成員"
                  scheduleBoundaryForAllocation={scheduleBoundaryForAllocation}
                />
              </div>
            )
          ) : null}
        </div>
      )}
      </div>

      <ProjectGanttFullscreen
        open={ganttExpanded}
        onClose={() => setGanttExpanded(false)}
        returnFocusRef={expandGanttBtnRef}
        projectId={id}
        project={project}
        projectName={project?.name}
        ganttMode="members"
        allocationOnly
        members={members}
        allocations={projectAllocations}
        onAllocationsUpdate={load}
        scheduleBoundaryForAllocation={scheduleBoundaryForAllocation}
        onProjectDatesSaved={() => load()}
        rangeWeeks={PROJECT_GANTT_RANGE_WEEKS}
        pastWeeks={PROJECT_GANTT_PAST_WEEKS}
        emptyHint="尚無時間分配，請關閉後在專案頁按『新增分配』。"
        onBarClick={openAllocationEditor}
      />

      {/* Task Modal */}
      {taskModal && (
        <Modal
          title={taskModal === 'create' ? '新增任務' : '編輯任務'}
          onClose={() => setTaskModal(null)}
        >
          <form onSubmit={saveTask} className="space-y-4">
            <div>
              <Label>任務名稱 *</Label>
              <Input
                value={taskForm.name}
                onChange={(v) => setTaskForm((f) => ({ ...f, name: v }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>類型</Label>
                <Select
                  value={taskForm.task_type}
                  onChange={(v) => setTaskForm((f) => ({ ...f, task_type: v }))}
                  options={TASK_TYPES}
                />
              </div>
              <div>
                <Label>狀態</Label>
                <Select
                  value={taskForm.status}
                  onChange={(v) => setTaskForm((f) => ({ ...f, status: v }))}
                  options={TASK_STATUSES}
                />
              </div>
              <div>
                <Label>優先級</Label>
                <Select
                  value={taskForm.priority}
                  onChange={(v) => setTaskForm((f) => ({ ...f, priority: v }))}
                  options={PRIORITIES}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>開始日期</Label>
                <Input
                  type="date"
                  value={taskForm.start_date}
                  onChange={(v) => setTaskForm((f) => ({ ...f, start_date: v }))}
                  min={projectBoundsYmd.start || undefined}
                  max={projectBoundsYmd.end || undefined}
                />
              </div>
              <div>
                <Label>結束日期</Label>
                <Input
                  type="date"
                  value={taskForm.end_date}
                  onChange={(v) => setTaskForm((f) => ({ ...f, end_date: v }))}
                  min={projectBoundsYmd.start || undefined}
                  max={projectBoundsYmd.end || undefined}
                />
              </div>
            </div>
            <div>
              <Label>指派給</Label>
              <Select
                value={taskForm.team_member_id}
                onChange={(v) => setTaskForm((f) => ({ ...f, team_member_id: v }))}
                options={members.map((m) => ({ value: m.id, label: `${m.name} (${m.role})` }))}
              />
            </div>
            <div>
              <Label>描述</Label>
              <textarea
                value={taskForm.description}
                onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
                className="w-full bg-gray-50 border border-gray-200 rounded-apple px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--ember)]"
              />
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="flex-1 bg-[var(--ink)] hover:opacity-90 text-white text-sm font-medium py-2.5 rounded-apple"
              >
                {taskModal === 'create' ? '建立任務' : '儲存'}
              </button>
              <button
                type="button"
                onClick={() => setTaskModal(null)}
                className="px-4 text-sm text-gray-500"
              >
                取消
              </button>
            </div>
            {taskModal !== 'create' ? (
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => delTask(taskModal)}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                >
                  刪除這個任務
                </button>
              </div>
            ) : null}
          </form>
        </Modal>
      )}

      {/* Project allocation modal */}
      {allocModalOpen && (
        <Modal
          title={editingAllocation ? '修改分配日期' : '新增專案時間分配'}
          onClose={() => {
            setAllocModalOpen(false);
            setEditingAllocation(null);
          }}
        >
          <form onSubmit={saveProjectAlloc} className="space-y-4">
            <div>
              <Label>成員 *</Label>
              <Select
                value={allocForm.member_id}
                onChange={(v) => setAllocForm((f) => ({ ...f, member_id: v }))}
                options={members.map((m) => ({ value: m.id, label: `${m.name} (${m.role})` }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>開始日期</Label>
                <Input
                  type="date"
                  value={allocForm.start_date}
                  onChange={(v) => setAllocForm((f) => ({ ...f, start_date: v }))}
                  required
                  min={projectBoundsYmd.start || undefined}
                  max={projectBoundsYmd.end || undefined}
                />
              </div>
              <div>
                <Label>結束日期</Label>
                <Input
                  type="date"
                  value={allocForm.end_date}
                  onChange={(v) => setAllocForm((f) => ({ ...f, end_date: v }))}
                  required
                  min={projectBoundsYmd.start || undefined}
                  max={projectBoundsYmd.end || undefined}
                />
              </div>
            </div>
            <div>
              <Label>備註</Label>
              <Input
                value={allocForm.notes}
                onChange={(v) => setAllocForm((f) => ({ ...f, notes: v }))}
              />
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="flex-1 bg-slate-800 hover:bg-slate-900 text-white text-sm font-medium py-2.5 rounded-apple"
              >
                {editingAllocation ? '儲存' : '建立'}
              </button>
              <button
                type="button"
                onClick={() => setAllocModalOpen(false)}
                className="px-4 text-sm text-gray-500"
              >
                取消
              </button>
            </div>
            {editingAllocation ? (
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={deleteEditingAllocation}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                >
                  刪除這筆分配
                </button>
              </div>
            ) : null}
          </form>
        </Modal>
      )}

      {editOpen && (
        <ProjectFormModal
          title="編輯專案"
          mode="edit"
          form={editForm}
          setForm={setEditForm}
          clients={clients}
          saveBusy={editBusy}
          onClose={() => setEditOpen(false)}
          onSubmit={saveProjectEdit}
          onDelete={!isAdmin ? undefined : async () => {
            if (!confirm(`刪除專案「${project.name}」？此動作無法還原。`)) return;
            await api.deleteProject(id);
            router.push('/projects');
          }}
        />
      )}
    </div>
  );
}

function ProjectRoomNav({ tab, onSelect, isAdmin }) {
  const rooms = isAdmin ? PROJECT_ROOMS : PROJECT_ROOMS.filter((room) => room.id !== 'client');
  return (
    <nav aria-label="專案閱讀順序" className="mb-4 md:mb-5">
      <div className="flex items-baseline gap-x-5 gap-y-2 overflow-x-auto pb-0.5">
        {rooms.map((room) => {
          const on = tab === room.id;
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => onSelect(room.id)}
              className={`shrink-0 whitespace-nowrap border-b pb-1 bg-transparent ${
                on
                  ? 'border-[var(--ember)] text-[var(--ink)]'
                  : 'border-transparent text-[var(--mist)] hover:text-[var(--ink)]'
              }`}
            >
              <span className="mr-1.5 text-xs tabular-nums">{room.n}</span>
              <span className={`text-[15px] md:text-base ${on ? 'font-semibold' : 'font-medium'}`}>
                {room.label}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSelect('work')}
          className={`ml-1 shrink-0 whitespace-nowrap border-b pb-1 bg-transparent text-[13px] md:text-sm ${
            tab === 'work'
              ? 'border-[var(--ember)] text-[var(--ink)] font-semibold'
              : 'border-transparent text-[var(--mist)] font-medium hover:text-[var(--ink)]'
          }`}
        >
          工作
        </button>
      </div>
    </nav>
  );
}

function IconExpandGantt({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M15 3h6v6" />
      <path d="M9 21H3v-6" />
      <path d="M21 3l-7 7" />
      <path d="M3 21l7-7" />
    </svg>
  );
}

function Modal({ title, onClose, children }) {
  useModalEscape(onClose);
  return (
    <ModalPortal>
    <div
      className="fixed inset-0 z-[260] flex items-center justify-center p-4 modal-backdrop animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-apple-xl shadow-apple-xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-slide-up">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400"
          >
            ✕
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
    </ModalPortal>
  );
}
function Label({ children }) {
  return <label className="block text-xs font-medium text-gray-500 mb-1.5">{children}</label>;
}
function Input({ type = 'text', value, onChange, required, placeholder, min, max }) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      placeholder={placeholder}
      min={min}
      max={max}
      className="w-full bg-gray-50 border border-gray-200 rounded-apple px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ember)]"
    />
  );
}
function Select({ value, onChange, options, required }) {
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      className="w-full bg-gray-50 border border-gray-200 rounded-apple px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--ember)]"
    >
      <option value="">請選擇</option>
      {opts.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
