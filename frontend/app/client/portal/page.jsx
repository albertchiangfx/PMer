'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '../../../lib/api';
import { fmt } from '../../../lib/utils';
import CompanyLogo from '../../../components/CompanyLogo';

export default function ClientPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadMe = useCallback(async () => {
    try {
      const me = await api.clientPortalMe();
      setUser(me?.user || null);
      const list = await api.clientPortalProjects();
      setProjects(Array.isArray(list) ? list : []);
      if (list?.[0]?.id) setSelectedId(String(list[0].id));
    } catch {
      router.replace('/client/login');
    }
  }, [router]);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    api
      .clientPortalProgress(selectedId)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || '載入失敗');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const onLogout = async () => {
    await api.clientPortalLogout().catch(() => {});
    router.replace('/client/login');
  };

  const onSendFeedback = async () => {
    if (!feedbackText.trim() || !selectedId) return;
    setBusy(true);
    setError('');
    try {
      await api.clientPortalPostFeedback(selectedId, { body: feedbackText.trim() });
      setFeedbackText('');
      const d = await api.clientPortalProgress(selectedId);
      setDetail(d);
    } catch (e) {
      setError(e?.message || '送出失敗');
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500 bg-[#e8e4dc]">
        載入中…
      </div>
    );
  }

  const milestones = detail?.progress?.milestones || [];
  const feedback = detail?.feedback || [];
  const percent = detail?.progress?.percent ?? 0;

  return (
    <div className="min-h-screen bg-[#e8e4dc] text-slate-900">
      <header className="border-b border-white/50 bg-white/70 backdrop-blur px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CompanyLogo variant="full" size={24} />
          <div className="ml-2 border-l border-[var(--line-strong)] pl-4">
            <p className="text-sm font-semibold">{user.client_name || '客戶入口'}</p>
            <p className="text-xs text-slate-500">{user.display_name || user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
        >
          登出
        </button>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <section>
          <h1 className="text-xl font-semibold mb-3">我的專案</h1>
          {projects.length === 0 ? (
            <p className="text-sm text-slate-500">尚無進行中專案。</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(String(p.id))}
                  className={`px-3 py-1.5 rounded text-sm font-medium border ${
                    String(p.id) === selectedId
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </section>

        {detail && (
          <>
            <section className="rounded-2xl bg-white/90 border border-white p-4 md:p-5 space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">{detail.project?.name}</h2>
                <span className="text-sm text-slate-500">{percent}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-slate-800" style={{ width: `${percent}%` }} />
              </div>
              <ol className="space-y-2 mt-3">
                {milestones.map((m, i) => {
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
                    <li key={m.id} className="flex flex-wrap gap-2 text-sm items-center">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${m.completed ? 'opacity-70' : ''}`}
                        style={{ backgroundColor: phaseColor }}
                      />
                      <span
                        className={m.completed ? 'line-through opacity-70' : ''}
                        style={{ color: phaseColor }}
                      >
                        {m.label}
                      </span>
                      <span className="text-xs text-slate-500 ml-auto">
                        {m.timeline_end_date ? fmt(m.timeline_end_date) : ''}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {detail.project?.id && projects.find((p) => String(p.id) === selectedId)?.hub_token ? (
                <a
                  href={`/c/${projects.find((p) => String(p.id) === selectedId).hub_token}`}
                  className="inline-block text-xs font-medium text-slate-700 underline"
                >
                  開啟公開協作頁（報價等）
                </a>
              ) : null}
            </section>

            <section className="rounded-2xl bg-white/90 border border-white p-4 md:p-5 space-y-3">
              <h2 className="text-base font-semibold">意見回饋</h2>
              {error ? <p className="text-sm text-rose-600">{error}</p> : null}
              <textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                rows={3}
                placeholder="留下修改意見或回饋…"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={busy || !feedbackText.trim()}
                onClick={onSendFeedback}
                className="rounded-lg bg-slate-900 text-white text-sm font-semibold px-4 py-2 disabled:opacity-50"
              >
                送出
              </button>
              <ul className="space-y-2 pt-2 border-t border-slate-100">
                {feedback.map((f) => (
                  <li key={f.id} className="text-sm">
                    <p className="text-slate-800 whitespace-pre-wrap">{f.body}</p>
                    <p className="text-[12px] text-slate-400 mt-0.5">
                      {f.author_label || '客戶'} · {fmt(f.created_at) || String(f.created_at || '').slice(0, 16)}
                    </p>
                  </li>
                ))}
                {feedback.length === 0 && (
                  <li className="text-xs text-slate-400">尚無留言</li>
                )}
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
