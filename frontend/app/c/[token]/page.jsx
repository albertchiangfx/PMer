'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { publicApi } from '../../../lib/public-api';
import PublicQuotationsPanel from '../../../components/client-public/PublicQuotationsPanel';
import ClientHubProgress from '../../../components/client-public/ClientHubProgress';
import { useIsMobileLayout } from '../../../lib/use-mobile-layout';
import CompanyLogo from '../../../components/CompanyLogo';
import { STUDIO_EMAIL } from '../../../lib/studio-brand';
import '../../../styles/client-public.css';

export default function ClientHubPage() {
  const params = useParams();
  const token = String(params?.token || '').trim();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const isMobile = useIsMobileLayout();

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    publicApi
      .getHub(token)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || '無法載入');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const quotations = data?.quotations || [];

  useEffect(() => {
    if (data?.project?.name) {
      document.title = `${data.project.name} · 客戶協作`;
    }
  }, [data]);

  const extras = useMemo(() => {
    if (!data) return null;
    const { links, coming_soon } = data;
    const hasLinks = (links?.length || 0) > 0;
    const hasSoon = Boolean(coming_soon?.contract || coming_soon?.invoice);
    if (!hasLinks && !hasSoon) return null;
    return (
      <section className="cp-extra">
        {hasLinks &&
          links.map((lnk, i) => (
            <a key={i} href={lnk.url} target="_blank" rel="noopener noreferrer" className="cp-link">
              {lnk.label}
            </a>
          ))}
        {hasSoon && (
          <p className="cp-soon">
            {[coming_soon.contract ? '合約確認' : null, coming_soon.invoice ? '發票與付款狀態' : null]
              .filter(Boolean)
              .join('、')}
            還沒放上來
          </p>
        )}
      </section>
    );
  }, [data, isMobile]);

  if (loading) {
    return (
      <div
        className="client-public client-public__page flex flex-col items-center justify-center gap-3"
        style={{ minHeight: '100vh', background: '#e8e4dc' }}
        aria-busy="true"
      >
        <div
          className="w-8 h-8 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"
          aria-hidden
        />
        <p className="text-sm text-slate-500">載入中…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        className="client-public client-public__page flex items-center justify-center px-6"
        style={{ minHeight: '100vh', background: '#e8e4dc' }}
      >
        <p className="text-slate-500 text-sm">{error || '找不到此協作頁'}</p>
      </div>
    );
  }

  const { studio, hub, project, client, progress } = data;

  return (
    <div className="client-public client-public__page client-public--studio">
      <div className="cp-sheet">
        <header className="cp-top">
          <div className="cp-brand">
            <CompanyLogo variant="full" size={26} />
            <div className="ml-2 border-l border-black/20 pl-4">
              <p className="cp-brand-name">{studio?.name || 'multi.design studio'}</p>
              {(studio?.contact_email || STUDIO_EMAIL) && (
                <p className="cp-brand-mail">{studio?.contact_email || STUDIO_EMAIL}</p>
              )}
            </div>
          </div>
          <p className="cp-client">{client?.name || '客戶'}</p>
        </header>

        <h1 className="cp-title">{project.name}</h1>
        {hub?.welcome_message && <p className="cp-welcome">{hub.welcome_message}</p>}

        <ClientHubProgress project={project} progress={progress} />

        {extras}

        {quotations.length > 0 ? (
          <PublicQuotationsPanel
            quotations={quotations}
            projectName={project.name}
            isMobile={isMobile}
          />
        ) : (
          <p className="cp-empty">這份還沒有公開的報價。</p>
        )}

        <p className="cp-foot">
          有問題直接找專案窗口
          <a href="/client/login">登入看進度</a>
        </p>
      </div>
    </div>
  );
}
