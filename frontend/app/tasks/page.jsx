'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import BackToDashboard from '../../components/BackToDashboard';
import {
  pageFrameClass,
  pageFrameHeaderClass,
  pageFrameScrollClass,
  surfacePadClass,
  surfaceSectionClass,
} from '../../lib/page-layout';
import { api } from '../../lib/api';
import { SCHEDULE_DATA_CHANGED_EVENT } from '../../lib/dashboard-sync';

function fmtYmd(d) {
  if (!d) return '—';
  try {
    return String(d).slice(0, 10);
  } catch {
    return '—';
  }
}

export default function MyTasksPage() {
  const [me, setMe] = useState(null);
  const [viewerId, setViewerId] = useState('');
  const [members, setMembers] = useState([]);
  /** Primary: project-level allocations (single source of truth). */
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncTick, setSyncTick] = useState(0);

  const isAdmin = me?.role === 'admin';

  useEffect(() => {
    api.me().then(setMe).catch(() => setMe(null));
  }, []);

  useEffect(() => {
    const onScheduleSync = () => setSyncTick((t) => t + 1);
    window.addEventListener(SCHEDULE_DATA_CHANGED_EVENT, onScheduleSync);
    return () => window.removeEventListener(SCHEDULE_DATA_CHANGED_EVENT, onScheduleSync);
  }, []);

  useEffect(() => {
    api
      .getTeamMembers({ status: 'active' })
      .then((m) => setMembers(m))
      .catch((e) => console.error(e));
  }, []);

  useEffect(() => {
    if (!members.length) return;
    if (!isAdmin) {
      const selfId = me?.team_member_id ? String(me.team_member_id) : '';
      if (selfId) setViewerId(selfId);
      return;
    }
    try {
      const saved = localStorage.getItem('sp.viewerMemberId');
      if (saved && members.some((m) => String(m.id) === String(saved))) {
        setViewerId(String(saved));
        return;
      }
    } catch {
      // ignore
    }
    setViewerId(String(members[0].id));
  }, [members, isAdmin, me?.team_member_id]);

  useEffect(() => {
    if (!viewerId) return;
    setLoading(true);
    api
      .getAllocations({ member_id: viewerId })
      .then((projectAllocRows) => {
        const pa = Array.isArray(projectAllocRows) ? projectAllocRows : [];
        const merged = pa.map((a) => ({ ...a, _rowKind: 'project' }));
        merged.sort((x, y) => String(y.start_date || '').localeCompare(String(x.start_date || '')));
        setRows(merged);
      })
      .catch((e) => {
        console.error(e);
        setRows([]);
      })
      .finally(() => setLoading(false));
  }, [viewerId, syncTick]);

  const viewer = useMemo(
    () => members.find((m) => String(m.id) === String(viewerId)),
    [members, viewerId]
  );

  return (
    <div className={pageFrameClass}>
      <div className={pageFrameHeaderClass}>
      <BackToDashboard className="mb-2 md:mb-4" />

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl md:text-3xl font-semibold tracking-tight text-slate-900">
            我的工作
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {viewer ? `${viewer.name} 被排到的時段。點一列進入該專案時程。` : '跨專案分配'}
          </p>
        </div>
      </div>
      </div>

      <div className={`${pageFrameScrollClass} mt-0 md:mt-0`}>
      <div className={`${surfaceSectionClass} ${surfacePadClass}`}>
        {loading ? (
          <div className="flex items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500">
            <p>目前沒有分配。</p>
            <Link href="/?focus=schedule#schedule" className="mt-2 inline-block font-semibold text-slate-800 underline">
              回總覽看工作室時程
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl bg-white/25 ring-1 ring-white/60 overflow-hidden">
            <div className="divide-y divide-white/40">
              {rows.map((a) => (
                <Link
                  key={a._rowKind === 'task' ? `t-${a.id}` : `p-${a.id}`}
                  href={a.project_id ? `/projects/${a.project_id}?tab=schedule` : '/projects'}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-white/40 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {a._rowKind === 'task'
                        ? a.task_name || '（未命名任務）'
                        : a.project_name || '（專案）'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {`分配 · ${fmtYmd(a.start_date)} → ${fmtYmd(a.end_date)}${
                        a.project_client_name ? ` · ${a.project_client_name}` : ''
                      }${a.notes ? ` · ${a.notes}` : ''}`}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold whitespace-nowrap text-slate-600">
                    時程
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
