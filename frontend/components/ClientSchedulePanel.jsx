'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { fmt } from '../lib/utils';

const PHASE_COLORS = [
  '#e07a2f',
  '#3d6bba',
  '#2f8f6b',
  '#c43d5a',
  '#7a5cc4',
  '#1f7a8c',
  '#b85c38',
  '#3f6f4a',
];

/**
 * Internal preview of the client-facing schedule (milestones).
 * Print / share via hub link.
 */
export default function ClientSchedulePanel({ projectId, project }) {
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hubToken, setHubToken] = useState(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const [ms, hub] = await Promise.all([
        api.getProjectMilestones(projectId),
        api.getClientHubByProject(projectId).catch(() => null),
      ]);
      setMilestones(Array.isArray(ms) ? ms : []);
      setHubToken(hub?.public_token || null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    return [...milestones].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  }, [milestones]);

  const done = rows.filter((m) => m.completed).length;
  const percent = rows.length ? Math.round((done / rows.length) * 100) : 0;

  const publicUrl =
    hubToken && typeof window !== 'undefined'
      ? `${window.location.origin}/c/${hubToken}`
      : hubToken
        ? `/c/${hubToken}`
        : null;

  const onPrint = () => {
    window.print();
  };

  const onCopyLink = async () => {
    if (!publicUrl) {
      alert('尚未建立客戶頁面，請先在下方建立並複製公開連結。');
      return;
    }
    try {
      await navigator.clipboard.writeText(publicUrl);
      alert('已複製客戶頁面連結');
    } catch {
      prompt('複製此連結：', publicUrl);
    }
  };

  return (
    <section className="client-schedule-panel border border-slate-200/80 rounded-2xl p-4 md:p-5 bg-slate-50/50 print:bg-white print:border-0">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">客戶時程表</h2>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={onCopyLink}
            className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-medium text-slate-800"
          >
            分享連結
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="text-sm px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-900 font-medium"
          >
            列印／匯出
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium text-slate-900">{project?.name || '專案'}</span>
        {project?.client_name ? (
          <span className="text-slate-500">· {project.client_name}</span>
        ) : null}
        <span className="text-slate-500">
          {done}/{rows.length || 0} · {percent}%
        </span>
      </div>

      {rows.length > 0 && (
        <div className="h-1.5 rounded-full bg-slate-200 mb-4 overflow-hidden">
          <div className="h-full bg-slate-800 rounded-full" style={{ width: `${percent}%` }} />
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-400 py-6 text-center">載入階段…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-400 py-6 text-center">
          還沒有階段。請到「階段」取名。
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((m, i) => (
            <li
              key={m.id || i}
              className="flex flex-wrap items-center gap-3 rounded-xl bg-white border border-slate-100 px-3 py-2.5"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: PHASE_COLORS[i % PHASE_COLORS.length] }}
              />
              <span
                className={`flex-1 min-w-[8rem] text-sm font-medium ${
                  m.completed ? 'line-through' : ''
                }`}
                style={{ color: PHASE_COLORS[i % PHASE_COLORS.length] }}
              >
                {m.label}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                {m.timeline_start_date || m.timeline_end_date
                  ? `${fmt(m.timeline_start_date) || '—'} → ${fmt(m.timeline_end_date) || '—'}`
                  : '未排期'}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
