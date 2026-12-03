'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { api } from '../lib/api';
import { commitAllocationDates } from '../lib/schedule/commit-allocation';
import Gantt from './Gantt';
import StudioProjectsGantt from './StudioProjectsGantt';
import ScheduleMonthCalendar from './ScheduleMonthCalendar';
import { GANTT_OFFSCREEN_DOT, GANTT_OFFSCREEN_DOT_STORAGE_KEY } from './ganttOffscreenDots';
import {
  notifyScheduleDataChanged,
  MILESTONE_DATA_CHANGED_EVENT,
} from '../lib/dashboard-sync';
import { validateIntervalWithinProject } from '../lib/projectScheduleBounds';
import { useModalEscape } from '../lib/use-modal-escape';
import ModalPortal from './ModalPortal';
import { isClosedProjectStatus } from '../lib/utils';

export default function SchedulePanel({
  defaultTab = 'studio',
  title = '工作時程',
  embedded = false,
  lookOnly = false,
}) {
  const [members, setMembers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [allocations, setAllocations] = useState([]);
  /** 專案 id → 里程碑列（含 timeline_detail_nodes），供 studio 甘特 keypoint 徽章／tooltip */
  const [milestonesByProject, setMilestonesByProject] = useState({});
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  /** studio = 全工作室依「專案」列；members = 依「分配／成員」列 */
  const [scheduleTab, setScheduleTab] = useState(defaultTab);
  /** timeline = 橫向時間軸；month = 月曆。同一批資料。 */
  const [presentation, setPresentation] = useState('timeline');
  /** 與甘特共用：依專案／依成員切換時保留同一時間列模式 */
  const [ganttTimelineMode, setGanttTimelineMode] = useState('auto');
  const [offscreenDotHex, setOffscreenDotHex] = useState(GANTT_OFFSCREEN_DOT.backgroundColor);
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [editingAllocation, setEditingAllocation] = useState(null);
  const [allocForm, setAllocForm] = useState(defaultAllocForm());
  const rangeWeeks = 16;

  function defaultAllocForm() {
    const today = new Date();
    const end = new Date(today);
    end.setDate(end.getDate() + 7);
    return {
      project_id: '',
      member_id: '',
      start_date: format(today, 'yyyy-MM-dd'),
      end_date: format(end, 'yyyy-MM-dd'),
      notes: '',
    };
  }

  const scheduleBoundaryForAllocation = useCallback(
    (alloc) => {
      const p = projects.find((x) => String(x.id) === String(alloc?.project_id));
      if (!p?.start_date || !p?.end_date) return null;
      return { start: String(p.start_date).slice(0, 10), end: String(p.end_date).slice(0, 10) };
    },
    [projects]
  );

  const allocModalDateBounds = useMemo(() => {
    const sp = projects.find((x) => String(x.id) === String(allocForm.project_id));
    if (!sp?.start_date || !sp?.end_date) return { min: undefined, max: undefined };
    return { min: String(sp.start_date).slice(0, 10), max: String(sp.end_date).slice(0, 10) };
  }, [projects, allocForm.project_id]);

  const load = useCallback(async () => {
    const [m, p, a] = await Promise.all([
      api.getTeamMembers({ status: 'active' }),
      api.getProjects(),
      api.getAllocations(),
    ]);
    setMembers(m);
    // 已完成／已取消不進工作室時程（仍可在專案列表查看）
    const all = Array.isArray(p) ? p : [];
    const open = all.filter((row) => !isClosedProjectStatus(row?.status));
    const openIds = new Set(open.map((row) => String(row.id)));
    setProjects(open);
    setAllocations(
      (Array.isArray(a) ? a : []).filter((row) => openIds.has(String(row.project_id)))
    );
    notifyScheduleDataChanged();
  }, []);

  // Only show the full-page spinner on the very first load. Subsequent
  // refreshes (e.g. after dragging a bar) should silently update data without
  // unmounting the Gantt — otherwise the Gantt would be remounted and lose
  // its internal scroll/zoom state.
  useEffect(() => {
    try {
      const stored = localStorage.getItem(GANTT_OFFSCREEN_DOT_STORAGE_KEY);
      if (stored && /^#[0-9a-fA-F]{6}$/.test(stored)) setOffscreenDotHex(stored);
    } catch (_) {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    load()
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load, version]);

  const refresh = () => setVersion((v) => v + 1);

  const projectIdsKey = useMemo(
    () =>
      (projects || [])
        .map((p) => String(p.id))
        .filter(Boolean)
        .sort()
        .join(','),
    [projects]
  );

  useEffect(() => {
    if (!projectIdsKey) {
      setMilestonesByProject({});
      return;
    }
    const ids = projectIdsKey.split(',').filter(Boolean);
    let cancelled = false;
    api
      .getProjectMilestonesByProjects(ids)
      .then((map) => {
        if (!cancelled) setMilestonesByProject(map && typeof map === 'object' ? map : {});
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setMilestonesByProject({});
      });
    return () => {
      cancelled = true;
    };
  }, [projectIdsKey, version]);

  useEffect(() => {
    const onMilestoneSync = () => setVersion((v) => v + 1);
    window.addEventListener(MILESTONE_DATA_CHANGED_EVENT, onMilestoneSync);
    return () => window.removeEventListener(MILESTONE_DATA_CHANGED_EVENT, onMilestoneSync);
  }, []);

  const saveAllocation = async (e) => {
    e.preventDefault();
    if (
      !allocForm.project_id ||
      !allocForm.member_id ||
      !allocForm.start_date ||
      !allocForm.end_date
    ) {
      alert('請選擇專案、成員並填寫開始／結束日期');
      return;
    }
    const proj = projects.find((x) => String(x.id) === String(allocForm.project_id));
    if (proj?.start_date && proj?.end_date) {
      const v = validateIntervalWithinProject(
        allocForm.start_date,
        allocForm.end_date,
        String(proj.start_date).slice(0, 10),
        String(proj.end_date).slice(0, 10)
      );
      if (!v.ok) {
        alert(v.message);
        return;
      }
    }
    try {
      const payload = {
        project_id: allocForm.project_id,
        member_id: allocForm.member_id,
        start_date: allocForm.start_date,
        end_date: allocForm.end_date,
        notes: allocForm.notes || undefined,
      };
      if (editingAllocation?.id) await api.updateAllocation(editingAllocation.id, payload);
      else await api.createAllocation(payload);
      setAllocModalOpen(false);
      setEditingAllocation(null);
      setAllocForm(defaultAllocForm());
      refresh();
    } catch (err) {
      if (err.data?.conflicts?.length) {
        alert(
          `時程衝突：${err.data.conflicts.map((c) => c.project_name || c.task_name || '分配').join('、')}`
        );
      } else {
        alert(err.message || '建立失敗');
      }
    }
  };

  const conflictCount = (() => {
    const byMember = {};
    for (const a of allocations) {
      const key = `${a.member_id || a.team_member_id}`;
      if (!byMember[key]) byMember[key] = [];
      byMember[key].push(a);
    }
    let count = 0;
    for (const allocs of Object.values(byMember)) {
      for (let i = 0; i < allocs.length; i++) {
        for (let j = i + 1; j < allocs.length; j++) {
          const a = allocs[i],
            b = allocs[j];
          if (a.start_date <= b.end_date && a.end_date >= b.start_date) count++;
        }
      }
    }
    return count;
  })();

  const headerMb = embedded ? 'mb-3' : 'mb-6';
  const tabsMb = embedded ? 'mb-2' : 'mb-4';

  const calendarEvents = useMemo(() => {
    if (scheduleTab === 'members') {
      return (allocations || [])
        .filter((a) => a.start_date && a.end_date)
        .map((a) => ({
          id: a.id,
          title: a.member_name || a.project_name || '分配',
          start: String(a.start_date).slice(0, 10),
          end: String(a.end_date).slice(0, 10),
          color: a.project_color || a.color || '#334155',
          kind: 'allocation',
          member_id: a.member_id,
          project_id: a.project_id,
        }));
    }
    return (projects || [])
      .map((p) => {
        let start = p.start_date ? String(p.start_date).slice(0, 10) : '';
        let end = p.end_date ? String(p.end_date).slice(0, 10) : '';
        if (!start || !end) {
          const mine = (allocations || []).filter(
            (a) => String(a.project_id) === String(p.id) && a.start_date && a.end_date
          );
          if (!mine.length) return null;
          start = mine.map((a) => String(a.start_date).slice(0, 10)).sort()[0];
          end = mine
            .map((a) => String(a.end_date).slice(0, 10))
            .sort()
            .slice(-1)[0];
        }
        return {
          id: p.id,
          title: p.name,
          start,
          end,
          color: p.color || '#334155',
          kind: 'project',
          project: p,
        };
      })
      .filter(Boolean);
  }, [scheduleTab, allocations, projects]);

  const commitCalendar = async (ev, start, end) => {
    if (ev.kind === 'allocation') {
      try {
        await commitAllocationDates(
          ev.id,
          {
            start_date: start,
            end_date: end,
            member_id: ev.member_id,
            project_id: ev.project_id,
          },
          { checkConflicts: true }
        );
      } catch (err) {
        const names = err?.data?.conflicts
          ?.map((c) => c.project_name || c.task_name || '另一段分配')
          .filter(Boolean);
        if (names?.length) throw new Error(`這個人這幾天已經排了：${names.join('、')}`);
        throw err;
      }
      refresh();
      return;
    }
    const project = ev.project;
    await api.updateProject(project.id, {
      name: project.name,
      client_id: project.client_id ?? null,
      description: project.description ?? '',
      budget: project.budget ?? null,
      status: project.status ?? 'planning',
      start_date: start,
      end_date: end,
      color: project.color || '#6366f1',
    });
    refresh();
  };

  return (
    <div className={embedded ? 'flex min-w-0 max-w-full flex-col' : 'min-w-0 max-w-full'}>
      {title ? (
        <div className={`shrink-0 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between ${headerMb}`}>
          <div>
            <h2 className="text-lg font-semibold text-slate-900 text-left">{title}</h2>
          </div>
          <div className="flex items-center gap-3 flex-wrap justify-start lg:justify-end" />
        </div>
      ) : null}

      <div className={`shrink-0 flex flex-wrap items-center justify-between gap-2 ${tabsMb}`}>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setScheduleTab('studio')}
            className={[
              'text-sm font-semibold pb-1 transition-colors border-b-2',
              scheduleTab === 'studio'
                ? 'text-[var(--ink)] border-[var(--ember)]'
                : 'text-[var(--mist)] border-transparent hover:text-[var(--ink)]',
            ].join(' ')}
          >
            依專案
          </button>
          <button
            type="button"
            onClick={() => setScheduleTab('members')}
            className={[
              'text-sm font-semibold pb-1 transition-colors border-b-2',
              scheduleTab === 'members'
                ? 'text-[var(--ink)] border-[var(--ember)]'
                : 'text-[var(--mist)] border-transparent hover:text-[var(--ink)]',
            ].join(' ')}
          >
            依成員
          </button>
          <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden />
          <button
            type="button"
            onClick={() => setPresentation('timeline')}
            className={[
              'text-sm font-semibold pb-1 transition-colors border-b-2',
              presentation === 'timeline'
                ? 'text-[var(--ink)] border-[var(--ember)]'
                : 'text-[var(--mist)] border-transparent hover:text-[var(--ink)]',
            ].join(' ')}
          >
            時間軸
          </button>
          <button
            type="button"
            onClick={() => setPresentation('month')}
            className={[
              'text-sm font-semibold pb-1 transition-colors border-b-2',
              presentation === 'month'
                ? 'text-[var(--ink)] border-[var(--ember)]'
                : 'text-[var(--mist)] border-transparent hover:text-[var(--ink)]',
            ].join(' ')}
          >
            月曆
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3">
            {presentation === 'timeline' && scheduleTab === 'members' && !lookOnly ? (
              <button
                type="button"
                onClick={() => {
                  setEditingAllocation(null);
                  setAllocForm(defaultAllocForm());
                  setAllocModalOpen(true);
                }}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-900"
              >
                ＋ 新增分配
              </button>
            ) : null}
        </div>
      </div>

      <div>
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : presentation === 'month' ? (
          <ScheduleMonthCalendar
            events={calendarEvents}
            onCommit={lookOnly ? undefined : commitCalendar}
            onDelete={
              lookOnly
                ? undefined
                : async (ev) => {
                    if (ev.kind !== 'allocation') return;
                    if (!confirm('刪除這筆時間分配？')) return;
                    await api.deleteAllocation(ev.id);
                    refresh();
                  }
            }
            readOnly={lookOnly}
          />
        ) : scheduleTab === 'studio' ? (
          <StudioProjectsGantt
            projects={projects}
            allocations={allocations}
            milestonesByProjectId={milestonesByProject}
            onUpdate={refresh}
            rangeWeeks={rangeWeeks}
            timelineMode={ganttTimelineMode}
            onTimelineModeChange={setGanttTimelineMode}
            offscreenDotColor={offscreenDotHex}
            enableProjectBarDrag={!lookOnly}
            embedded={embedded}
          />
        ) : (
          <Gantt
            members={members}
            allocations={allocations}
            onUpdate={refresh}
            rangeWeeks={rangeWeeks}
            onBarClick={
              lookOnly
                ? undefined
                : (a) => {
                    setEditingAllocation(a);
                    setAllocForm({
                      project_id: String(a.project_id || ''),
                      member_id: String(a.member_id || a.team_member_id || ''),
                      start_date: String(a.start_date || '').slice(0, 10),
                      end_date: String(a.end_date || '').slice(0, 10),
                      notes: a.notes || '',
                    });
                    setAllocModalOpen(true);
                  }
            }
            allowDrag={!lookOnly}
            emptyHint={lookOnly ? '尚無分配' : '尚無分配'}
            timelineMode={ganttTimelineMode}
            onTimelineModeChange={setGanttTimelineMode}
            offscreenDotColor={offscreenDotHex}
            scheduleBoundaryForAllocation={scheduleBoundaryForAllocation}
            embedded={embedded}
          />
        )}
      </div>

      {allocModalOpen && (
        <Modal
          title={editingAllocation ? '修改時間分配' : '新增時間分配（全域時程）'}
          onClose={() => {
            setAllocModalOpen(false);
            setEditingAllocation(null);
          }}
        >
          <form onSubmit={saveAllocation} className="space-y-4">
            <div>
              <Label>專案 *</Label>
              <Select
                value={allocForm.project_id}
                onChange={(v) => setAllocForm((f) => ({ ...f, project_id: v }))}
                options={projects.map((p) => ({ value: p.id, label: p.name }))}
                required
              />
            </div>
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
                  min={allocModalDateBounds.min}
                  max={allocModalDateBounds.max}
                />
              </div>
              <div>
                <Label>結束日期</Label>
                <Input
                  type="date"
                  value={allocForm.end_date}
                  onChange={(v) => setAllocForm((f) => ({ ...f, end_date: v }))}
                  required
                  min={allocModalDateBounds.min}
                  max={allocModalDateBounds.max}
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
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2.5 rounded-apple"
              >
                {editingAllocation ? '儲存' : '建立'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAllocModalOpen(false);
                  setEditingAllocation(null);
                }}
                className="px-4 text-sm text-gray-500"
              >
                取消
              </button>
            </div>
            {editingAllocation ? (
              <div className="pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm('刪除這筆時間分配？')) return;
                    try {
                      await api.deleteAllocation(editingAllocation.id);
                      setAllocModalOpen(false);
                      setEditingAllocation(null);
                      refresh();
                    } catch (err) {
                      alert(err.message || '刪除失敗');
                    }
                  }}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                >
                  刪除這筆分配
                </button>
              </div>
            ) : null}
          </form>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }) {
  useModalEscape(onClose);
  return (
    <ModalPortal>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-apple-xl shadow-apple-xl w-full max-w-lg max-h-[90vh] overflow-y-auto animate-slide-up">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button
            type="button"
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
function Input({ type = 'text', value, onChange, required, min, max }) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      min={min}
      max={max}
      className="w-full bg-gray-50 border border-gray-200 rounded-apple px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
    />
  );
}
function Select({ value, onChange, options, required }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      className="w-full bg-gray-50 border border-gray-200 rounded-apple px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
    >
      <option value="">請選擇</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
