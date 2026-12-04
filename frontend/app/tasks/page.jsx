'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import DailyTasksCard from '../../components/DailyTasksCard';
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
  const [projects, setProjects] = useState([]);

  const isAdmin = me?.role === 'admin';

  useEffect(() => {
    api.me().then(setMe).catch(() => setMe(null));
    api
      .getProjects()
      .then((p) => setProjects(Array.isArray(p) ? p : []))
      .catch(() => setProjects([]));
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

  const [todayYmd, setTodayYmd] = useState('');
  useEffect(() => setTodayYmd(new Date().toLocaleDateString('sv-SE')), []);
  const current = rows.filter((a) => String(a.end_date || '').slice(0, 10) >= todayYmd);
  const past = rows.filter((a) => String(a.end_date || '').slice(0, 10) < todayYmd);

  return (
    <div className={pageFrameClass}>
      <header className="flex flex-wrap items-end justify-between gap-4 mb-6 md:mb-8">
        <div>
          <p className="eyebrow">{viewer ? viewer.name : '任務'}</p>
          <h1 className="page-title mt-2">任務</h1>
          <p className="mt-2 text-[14px] text-[var(--mist)]">
            左邊是自己記的日常待辦；右邊是被排進專案的時段。
          </p>
        </div>
        {isAdmin && members.length > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-[var(--mist)]">
            <span>成員</span>
            <select
              value={viewerId}
              onChange={(e) => {
                setViewerId(e.target.value);
                try {
                  localStorage.setItem('sp.viewerMemberId', e.target.value);
                } catch {
                  // ignore
                }
              }}
              className="h-9 px-3 text-[13px]"
            >
              {members.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      <div className="bento">
        <DailyTasksCard className="col-span-12 lg:col-span-7" memberId={viewerId} projects={projects} />

        <section className="glass col-span-12 lg:col-span-5 p-5 md:p-6 self-start">
          <header className="flex items-baseline justify-between">
            <h2 className="text-[17px] font-semibold">專案時段</h2>
            <span className="text-[13px] text-[var(--mist)] tabular">{loading ? '…' : `${current.length} 段進行中`}</span>
          </header>
          {loading ? (
            <div className="mt-4 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-10" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="mt-6 mb-2 text-[14px] text-[var(--mist)]">
              還沒被排進任何專案。排時段在
              <Link href="/projects" className="mx-1 font-semibold text-[var(--ink)] underline underline-offset-4">專案</Link>
              的時程裡。
            </p>
          ) : (
            <>
              <AllocList rows={current} />
              {past.length > 0 && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-[13px] text-[var(--mist)] hover:text-[var(--ink)]">
                    已結束的 {past.length} 段
                  </summary>
                  <AllocList rows={past} muted />
                </details>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function AllocList({ rows, muted }) {
  if (!rows.length) return <p className="mt-4 text-[14px] text-[var(--mist)]">目前沒有進行中的時段。</p>;
  return (
    <ul className={`mt-3 row-list ${muted ? 'opacity-60' : ''}`}>
      {rows.map((a) => (
        <li key={a.id}>
          <Link
            href={a.project_id ? `/projects/${a.project_id}?tab=schedule` : '/projects'}
            className="flex items-center gap-3 py-3 -mx-2 px-2 rounded-xl row-hover"
          >
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: a.project_color || 'var(--mist)' }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium">{a.project_name || '（專案）'}</span>
              <span className="block truncate text-[12px] text-[var(--mist)]">
                {a.notes ? `${a.notes} · ` : ''}
                {a.project_client_name || '無客戶'}
              </span>
            </span>
            <span className="text-[12px] text-[var(--mist)] tabular shrink-0">
              {fmtMd(a.start_date)} – {fmtMd(a.end_date)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function fmtMd(d) {
  if (!d) return '—';
  const [, m, day] = String(d).slice(0, 10).split('-');
  return `${Number(m)}/${Number(day)}`;
}
