'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { shellRowHeightClass } from '../lib/page-layout';
import { STUDIO_NAME } from '../lib/studio-brand';
import CompanyLogo from './CompanyLogo';
import { api } from '../lib/api';

function viewerInitials(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  if (/[一-鿿]/.test(trimmed)) {
    return Array.from(trimmed).slice(-2).join('');
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  const initials = parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  return initials || trimmed.slice(0, 2).toUpperCase();
}

/**
 * 導覽分三群：每天用的（總覽／專案／任務）、生意（客戶／報價／合約／發票，admin）、團隊。
 * 每天要用的動詞都在一級導覽，不藏在頁內。
 */
const NAV_GROUPS = [
  {
    key: 'work',
    label: null,
    items: [
      { href: '/', label: '總覽', mobileLabel: '今日', icon: IconGrid },
      { href: '/projects', label: '專案', icon: IconFolder },
      { href: '/tasks', label: '任務', icon: IconCheck },
      { href: '/calendar', label: '行事曆', icon: IconCalendar },
    ],
  },
  {
    key: 'biz',
    label: '業務',
    adminOnly: true,
    items: [
      { href: '/clients', label: '客戶', icon: IconBriefcase },
      { href: '/quotations', label: '報價單', mobileLabel: '報價', icon: IconQuote },
      { href: '/contracts', label: '合約', icon: IconContract },
      { href: '/invoices', label: '發票', icon: IconReceipt },
    ],
  },
  {
    key: 'team',
    label: '團隊',
    items: [{ href: '/team', label: '成員', icon: IconUsers }],
  },
];

const MOBILE_NAV_HREFS = ['/', '/projects', '/calendar', '/tasks'];

function groupsForRole(role) {
  return NAV_GROUPS.filter((g) => !g.adminOnly || role === 'admin');
}

function mobileNavForRole(role) {
  const all = groupsForRole(role).flatMap((g) => g.items);
  const main = MOBILE_NAV_HREFS.map((h) => all.find((n) => n.href === h)).filter(Boolean);
  const more = [
    ...all.filter((n) => !MOBILE_NAV_HREFS.includes(n.href)),
    { href: '/settings', label: '設定', icon: IconGear },
  ];
  return { main, more };
}

function navItemActive(path, href) {
  if (href === '/') return path === '/' || path.startsWith('/schedule');
  return path === href || path.startsWith(`${href}/`);
}

/** 客戶公開頁／客戶登入入口：不顯示內部導覽（注意 /clients 是內部頁） */
function isPublicClientRoute(path) {
  if (!path) return false;
  return path.startsWith('/c/') || path === '/client' || path.startsWith('/client/');
}

/** 業務頁（客戶、報價、合約、發票）只給管理者；其他角色直接看到一句話，不是一頁 0 筆或錯誤。 */
function isAdminRoute(path) {
  return ['/clients', '/quotations', '/contracts', '/invoices'].some(
    (p) => path === p || path?.startsWith(`${p}/`)
  );
}

function AdminOnlyNotice() {
  return (
    <div className="glass max-w-xl mx-auto mt-16 p-10 text-center">
      <p className="text-[20px] font-semibold">這頁只有管理者看得到</p>
      <p className="mt-2 text-[14px] text-[var(--mist)]">客戶、報價、合約與發票由管理者處理。需要的話請找管理者。</p>
      <Link href="/" className="btn-ink mt-6">回總覽</Link>
    </div>
  );
}

function isAuthRoute(path) {
  return path === '/login' || path === '/set-password' || path?.startsWith('/activate');
}

export default function AppShell({ children }) {
  const path = usePathname();
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [viewerTitle, setViewerTitle] = useState('');
  const [viewerRole, setViewerRole] = useState('');
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('sp.navCollapsed') === '1') setNavCollapsed(true);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    // 登入頁不要打 /me，避免快取到「未登入」造成跳轉迴圈
    if (isPublicClientRoute(path) || isAuthRoute(path)) return;
    let cancelled = false;
    api
      .me()
      .then((me) => {
        if (cancelled) return;
        setViewerTitle(me?.display_name || me?.username || '');
        setViewerRole(me?.role || '');
        setAuthChecked(true);
      })
      .catch(() => {
        if (cancelled) return;
        setViewerTitle('');
        setViewerRole('');
        setAuthChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  const initials = useMemo(() => viewerInitials(viewerTitle), [viewerTitle]);
  const groups = useMemo(() => groupsForRole(viewerRole), [viewerRole]);
  const mobileNav = useMemo(() => mobileNavForRole(viewerRole), [viewerRole]);

  const toggleCollapsed = () => {
    setNavCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem('sp.navCollapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  if (isPublicClientRoute(path) || isAuthRoute(path)) {
    return <>{children}</>;
  }

  if (authChecked && !viewerTitle && typeof window !== 'undefined') {
    window.location.href = `/login?next=${encodeURIComponent(path)}`;
    return null;
  }

  return (
    <div className="app-bg min-h-screen text-[var(--ink)] max-sm:flex max-sm:flex-col max-sm:min-h-[100dvh]">
      <div className={`flex w-full items-stretch max-sm:flex-1 max-sm:min-h-0 ${shellRowHeightClass}`}>
        <div className="studio-rail hidden sm:flex shrink-0 flex-col sticky top-0 self-start h-screen z-30 p-3 pr-0">
          <NavPanel
            path={path}
            collapsed={navCollapsed}
            onToggle={toggleCollapsed}
            viewerTitle={viewerTitle}
            viewerRole={viewerRole}
            viewerInitials={initials}
            groups={groups}
          />
        </div>

        <main className="relative flex flex-1 min-w-0 max-w-full flex-col overflow-x-clip px-4 py-5 md:px-10 md:py-8 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] sm:pb-10">
          {isAdminRoute(path) && viewerRole !== 'admin' ? (authChecked ? <AdminOnlyNotice /> : null) : children}
        </main>
      </div>

      <MobileBottomNav path={path} navItems={mobileNav} />
    </div>
  );
}

/** 手機版：底部毛玻璃分頁列；放不下的頁面收在「更多」 */
function MobileBottomNav({ path, navItems }) {
  const { main, more } = navItems;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const moreActive = more.some((n) => navItemActive(path, n.href));
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 sm:hidden modal-backdrop" onClick={() => setOpen(false)} aria-hidden />
      )}
      {open && (
        <div
          className="fixed left-3 right-3 z-50 sm:hidden rounded-[16px] bg-white/95 p-2 shadow-[var(--shadow-float)]"
          style={{ bottom: 'calc(84px + env(safe-area-inset-bottom, 0px))' }}
          role="menu"
        >
          {more.map((n) => {
            const Icon = n.icon;
            const active = navItemActive(path, n.href);
            return (
              <Link key={n.href} href={n.href} role="menuitem" className={`nav-link ${active ? 'is-active' : ''}`}>
                <span className="nav-ico h-5 w-5 grid place-items-center [&_svg]:h-5 [&_svg]:w-5">
                  <Icon />
                </span>
                {n.label}
              </Link>
            );
          })}
        </div>
      )}
      <nav
        className="mobile-tabbar fixed left-3 right-3 z-50 sm:hidden rounded-[16px]"
        style={{ bottom: 'calc(10px + env(safe-area-inset-bottom, 0px))' }}
        aria-label="主要導覽"
      >
        <div className="flex items-stretch justify-around max-w-lg mx-auto h-16">
          {main.map((n) => {
            const active = navItemActive(path, n.href);
            const Icon = n.icon;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`relative flex flex-1 flex-col items-center justify-center gap-1 min-w-0 ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--mist)]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <span className={`h-5 w-5 grid place-items-center [&_svg]:h-5 [&_svg]:w-5 ${active ? 'text-[var(--accent)]' : ''}`}>
                  <Icon />
                </span>
                <span className={`text-[11px] leading-none ${active ? 'font-semibold' : 'font-medium'}`}>
                  {n.mobileLabel || n.label}
                </span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className={`relative flex flex-1 flex-col items-center justify-center gap-1 min-w-0 ${
              moreActive || open ? 'text-[var(--ink)]' : 'text-[var(--mist)]'
            }`}
          >
            <span className={`h-5 w-5 grid place-items-center ${moreActive ? 'text-[var(--accent)]' : ''}`}>
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <circle cx="5" cy="12" r="1.8" />
                <circle cx="12" cy="12" r="1.8" />
                <circle cx="19" cy="12" r="1.8" />
              </svg>
            </span>
            <span className={`text-[11px] leading-none ${moreActive ? 'font-semibold' : 'font-medium'}`}>更多</span>
          </button>
        </div>
      </nav>
    </>
  );
}

/** 桌面：浮動毛玻璃側欄，可收合成圖示列 */
function NavPanel({ path, collapsed, onToggle, viewerTitle, viewerRole, viewerInitials, groups }) {
  const roleLabel = viewerRole === 'admin' ? '管理者' : viewerRole === 'artist' ? '成員' : viewerRole || '';
  return (
    <aside
      className={`nav-light flex h-full flex-col ${collapsed ? 'w-[68px] items-center px-2' : 'w-[232px] px-3'} py-4 transition-[width] duration-200`}
    >
      <div className={`flex items-center gap-2.5 shrink-0 mb-4 ${collapsed ? 'flex-col' : 'px-1'}`}>
        <button
          type="button"
          onClick={collapsed ? onToggle : undefined}
          className="h-10 w-10 rounded-2xl bg-white/80 grid place-items-center shrink-0 shadow-sm"
          aria-label={collapsed ? '展開導覽' : STUDIO_NAME}
          title={collapsed ? '展開導覽' : STUDIO_NAME}
          tabIndex={collapsed ? 0 : -1}
        >
          <CompanyLogo size={20} />
        </button>
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold leading-tight" title={STUDIO_NAME}>{STUDIO_NAME}</p>
              <p className="truncate text-[12px] text-[var(--mist)]">專案管理</p>
            </div>
            <button
              type="button"
              onClick={onToggle}
              className="h-8 w-8 rounded-xl grid place-items-center text-[var(--mist)] hover:text-[var(--ink)] hover:bg-white/60 shrink-0"
              aria-label="收合導覽"
              title="收合導覽"
            >
              <span className="h-4 w-4">
                <IconCollapse />
              </span>
            </button>
          </>
        )}
      </div>

      <nav className="flex flex-col flex-1 min-h-0 w-full overflow-y-auto overscroll-contain" aria-label="導覽">
        {groups.map((g) => (
          <div key={g.key} className="flex flex-col gap-0.5">
            {g.label ? (
              collapsed ? (
                <div className="mx-auto my-2 h-px w-6 bg-[var(--line-strong)]" />
              ) : (
                <p className="nav-section">{g.label}</p>
              )
            ) : null}
            {g.items.map((n) => (
              <NavLink
                key={n.href}
                href={n.href}
                label={n.label}
                active={navItemActive(path, n.href)}
                collapsed={collapsed}
                icon={<n.icon />}
              />
            ))}
          </div>
        ))}
      </nav>

      <div className="mt-auto pt-3 w-full flex flex-col gap-1">
        <NavLink
          href="/settings"
          label="設定"
          active={path.startsWith('/settings')}
          collapsed={collapsed}
          icon={<IconGear />}
        />
        <div
          className={`flex items-center gap-2.5 rounded-2xl bg-white/55 p-2 ${collapsed ? 'justify-center' : ''}`}
          title={viewerTitle}
        >
          <span className="h-8 w-8 rounded-full grid place-items-center text-[12px] font-semibold text-white shrink-0 bg-gradient-to-br from-[#8fa3c4] to-[#33476e]">
            {viewerInitials || '·'}
          </span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold leading-tight">{viewerTitle || '—'}</p>
              <p className="truncate text-[12px] text-[var(--mist)]">{roleLabel}</p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

function NavLink({ href, label, icon, active, collapsed }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className={`nav-link ${active ? 'is-active' : ''} ${collapsed ? 'justify-center !px-0 w-11' : ''}`}
    >
      <span className="nav-ico h-[18px] w-[18px] grid place-items-center shrink-0 [&_svg]:h-[18px] [&_svg]:w-[18px]">
        {icon}
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <path d="m8.5 12.2 2.4 2.4 4.8-5" />
    </svg>
  );
}

function IconHome() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M3 10.5 12 3l9 7.5V21a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 21V10.5Z" />
      <path d="M9.5 22.5V14a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v8.5" />
    </svg>
  );
}
function IconStack() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3Z" />
      <path d="M3.5 12 12 16.5 20.5 12" />
      <path d="M3.5 16.5 12 21l8.5-4.5" />
    </svg>
  );
}
function IconUsersMini() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M16 21c0-2.5-2-4.5-4.5-4.5S7 18.5 7 21" />
      <path d="M12 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
    </svg>
  );
}
function IconReceiptMini() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M6 3h12v18l-2-1-2 1-2-1-2 1-2-1-2 1V3Z" />
      <path d="M9 7h6" />
      <path d="M9 11h6" />
      <path d="M9 15h4" />
    </svg>
  );
}
function IconClock() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}
function IconContract() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h3" />
      <path d="M8 17h8" />
      <path d="M16.5 12.5c.8-.8 2.1-.8 2.9 0 .8.8.8 2.1 0 2.9L16 18.8l-2 .5.5-2 3.4-3.3Z" />
    </svg>
  );
}

function IconGrid() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M4 4h7v7H4V4Z" />
      <path d="M13 4h7v7h-7V4Z" />
      <path d="M4 13h7v7H4v-7Z" />
      <path d="M13 13h7v7h-7v-7Z" />
    </svg>
  );
}
function IconFolder() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v11Z" />
    </svg>
  );
}
function IconCalendar() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M7 2v4" />
      <path d="M17 2v4" />
      <path d="M3 9h18" />
      <path d="M5 6h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
    </svg>
  );
}
function IconUsers() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M16 21c0-2.5-2-4.5-4.5-4.5S7 18.5 7 21" />
      <path d="M12 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
    </svg>
  );
}
function IconBriefcase() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 7h18v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
      <path d="M3 12h18" />
    </svg>
  );
}
function IconCollaboration() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}
function IconQuote() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <path d="M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1H9V5Z" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
      <path d="M9.5 9.5h.01" />
    </svg>
  );
}
function IconReceipt() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M6 3h12v18l-2-1-2 1-2-1-2 1-2-1-2 1V3Z" />
      <path d="M9 7h6" />
      <path d="M9 11h6" />
      <path d="M9 15h4" />
    </svg>
  );
}

function IconGear() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M4 6h10" />
      <path d="M18 6h2" />
      <path d="M14 6a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" />
      <path d="M4 12h2" />
      <path d="M10 12h10" />
      <path d="M6 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" />
      <path d="M4 18h10" />
      <path d="M18 18h2" />
      <path d="M14 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z" />
    </svg>
  );
}

function IconCollapse() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M20 12H8" />
      <path d="M12 6l-6 6 6 6" />
    </svg>
  );
}

function IconExpand() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
    >
      <path d="M4 12h12" />
      <path d="M12 6l6 6-6 6" />
    </svg>
  );
}
