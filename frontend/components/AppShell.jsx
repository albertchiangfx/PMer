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
  if (/[\u4e00-\u9fff]/.test(trimmed)) {
    // 中文：取後兩字（避免只顯示姓氏）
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
 * Desktop primary rail — redesigned IA:
 * 總覽(提醒+時程)／專案／我的工作／客戶／成員
 * 報價／合約／發票／協作降為頁內入口，不再佔一級導覽。
 */
const NAV = [
  { href: '/', label: '總覽', mobileLabel: '今日', icon: IconGrid },
  { href: '/projects', label: '專案', icon: IconFolder },
  { href: '/tasks', label: '我的工作', mobileLabel: '工作', icon: IconStack },
  { href: '/clients', label: '客戶', mobileLabel: '客戶', icon: IconBriefcase },
  { href: '/team', label: '成員', icon: IconUsers },
];

/** Mobile: 總覽／專案／客戶／我的工作／設定（時程在總覽內） */
const MOBILE_NAV_HREFS = new Set(['/', '/projects', '/clients', '/tasks']);

function navForRole(role) {
  if (role === 'admin') return NAV;
  return NAV.filter((item) => item.href !== '/clients');
}

function mobileNavForRole(role) {
  return [
    ...navForRole(role).filter((n) => MOBILE_NAV_HREFS.has(n.href)),
    { href: '/settings', label: '設定', icon: IconGear },
  ];
}

function navItemActive(path, href) {
  if (href === '/') return path === '/' || path.startsWith('/schedule');
  return path.startsWith(href);
}

/** Light glass sidebar (Fieldnote-style) — no dark pill. */
const NAV_STYLE = {
  railWidth: 'w-[76px]',
  sidebarWidth: 'w-[248px]',
};

/** 客戶公開頁／客戶登入入口：不顯示內部導覽 */
function isPublicClientRoute(path) {
  return path?.startsWith('/c/') || path?.startsWith('/client');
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
  const [navHover, setNavHover] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('sp.navCollapsed');
      if (saved === '1') setNavCollapsed(true);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    // Important: avoid fetching /me on auth routes.
    // If we fetch on /login (before user logs in), we'd cache "not logged in"
    // and then bounce / -> /login -> / after login completes.
    if (isPublicClientRoute(path) || isAuthRoute(path)) return;

    let cancelled = false;
    setAuthChecked(false);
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
  const desktopNav = useMemo(() => navForRole(viewerRole), [viewerRole]);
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

  // Hover-to-expand behavior: when collapsed, hovering the left nav reveals the full sidebar.
  const showSidebar = !navCollapsed || navHover;
  const showRail = navCollapsed && !navHover;

  if (isPublicClientRoute(path)) {
    return <>{children}</>;
  }

  if (isAuthRoute(path)) {
    return <>{children}</>;
  }

  // Redirect only after we've actually checked /me, to avoid login->dashboard flicker.
  if (
    authChecked &&
    !viewerTitle &&
    typeof window !== 'undefined' &&
    path !== '/login' &&
    !path.startsWith('/activate')
  ) {
    window.location.href = `/login?next=${encodeURIComponent(path)}`;
    return null;
  }

  return (
    <div className="app-bg min-h-screen text-[var(--ink)] max-sm:flex max-sm:flex-col max-sm:min-h-[100dvh]">
      <div className={`flex w-full items-stretch max-sm:flex-1 max-sm:min-h-0 ${shellRowHeightClass}`}>
        <div
          className="studio-rail hidden sm:flex shrink-0 flex-col sticky top-0 self-start h-screen z-30"
          onMouseEnter={() => setNavHover(true)}
          onMouseLeave={() => setNavHover(false)}
        >
          {showRail ? (
            <NavRail path={path} onExpand={toggleCollapsed} navItems={desktopNav} />
          ) : (
            <NavSidebar
              path={path}
              onCollapse={toggleCollapsed}
              viewerTitle={viewerTitle}
              viewerRole={viewerRole}
              viewerInitials={initials}
              navItems={desktopNav}
            />
          )}
        </div>

        <main className="relative flex flex-1 min-w-0 max-w-full flex-col overflow-x-clip px-4 py-5 md:px-8 md:py-6 pb-[calc(5.625rem+env(safe-area-inset-bottom,0px))] sm:pb-8">
          {children}
        </main>
      </div>

      <MobileBottomNav path={path} navItems={mobileNav} />
    </div>
  );
}

/** 手機版：原左側導覽改為底部橫列 */
function MobileBottomNav({ path, navItems }) {
  return (
    <nav
      className="studio-rail fixed bottom-0 left-0 right-0 z-50 sm:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="主要導覽"
    >
      <div className="flex items-stretch justify-around max-w-lg mx-auto min-h-[5.625rem]">
        {navItems.map((n) => {
          const active = navItemActive(path, n.href);
          const Icon = n.icon;
          const label = n.mobileLabel || n.label;
          return (
            <Link
              key={n.href}
              href={n.href}
              className={[
                'relative flex flex-1 flex-col items-center justify-center gap-1 min-w-0 min-h-[5.625rem] py-3 px-1 transition-colors',
                active ? 'text-slate-900' : 'text-slate-500 active:text-slate-700',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              {active ? (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-slate-800" />
              ) : null}
              <span
                className="h-9 w-9 shrink-0 grid place-items-center [&_svg]:h-5 [&_svg]:w-5"
              >
                <Icon />
              </span>
              <span
                className={`text-[10px] font-semibold leading-none truncate max-w-full ${
                  active ? 'text-slate-900' : 'text-slate-600'
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Collapsed: light glass icon rail */
function NavRail({ path, onExpand, navItems }) {
  return (
    <aside
      className={`nav-light flex h-full min-h-full flex-col items-center ${NAV_STYLE.railWidth} px-2 py-3`}
    >
      <button
        type="button"
        onClick={onExpand}
        className="glass-well h-11 w-11 rounded-full grid place-items-center text-[var(--ink)] transition-apple shrink-0"
        aria-label="展開導覽"
        title="展開導覽"
      >
        <CompanyLogo size={22} />
      </button>
      <div className="my-3 h-px w-8 bg-[rgba(90,100,120,0.18)] shrink-0" />
      <nav className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto overscroll-contain w-full">
        {navItems.map((n) => {
          const Icon = n.icon;
          return (
            <RailItem
              key={n.href}
              active={navItemActive(path, n.href)}
              href={n.href}
              label={n.label}
            >
              <Icon />
            </RailItem>
          );
        })}
      </nav>
      <div className="mt-auto pt-2">
        <RailItem href="/settings" active={path.startsWith('/settings')} label="設定">
          <IconGear />
        </RailItem>
      </div>
    </aside>
  );
}

/** Expanded: light glass workspace sidebar */
function NavSidebar({ path, onCollapse, viewerTitle, viewerRole, viewerInitials, navItems }) {
  return (
    <aside
      className={`nav-light flex h-full min-h-full flex-col ${NAV_STYLE.sidebarWidth} px-3 py-4`}
    >
      <div className="flex items-center gap-2.5 shrink-0 px-1 mb-5">
        <span className="h-8 w-8 grid place-items-center shrink-0">
          <CompanyLogo size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-[var(--ink)] leading-tight">
            {STUDIO_NAME}
          </p>
          <p className="truncate text-[11px] text-[var(--mist)]">
            {viewerTitle || '工作室'}
          </p>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          className="h-8 w-8 grid place-items-center text-[var(--mist)] hover:text-[var(--ink)] shrink-0"
          aria-label="收合導覽"
          title="收合導覽"
        >
          <span className="h-4 w-4">
            <IconCollapse />
          </span>
        </button>
      </div>

      <nav className="flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {navItems.map((n) => {
          const active = navItemActive(path, n.href);
          const Icon = n.icon;
          return (
            <SidebarLink
              key={n.href}
              href={n.href}
              label={n.label}
              active={active}
              icon={<Icon />}
            />
          );
        })}
      </nav>

      <div className="mt-auto pt-3 border-t border-[var(--line)]">
        <p className="px-2 pb-2 text-[12px] text-[var(--mist)] truncate">
          {viewerInitials ? `${viewerInitials} · ` : ''}
          {viewerRole || '工作室'}
        </p>
        <SidebarLink
          href="/settings"
          label="設定"
          active={path.startsWith('/settings')}
          icon={<IconGear />}
        />
      </div>
    </aside>
  );
}

function RailItem({ children, href, active, label }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className={[
        'relative h-9 w-9 rounded-md grid place-items-center',
        active
          ? 'bg-[var(--paper-2)] text-[var(--ink)]'
          : 'text-[var(--mist)] hover:bg-[var(--paper-2)] hover:text-[var(--ink)]',
      ].join(' ')}
    >
      <span className="h-[18px] w-[18px]">{children}</span>
    </Link>
  );
}

function SidebarLink({ href, label, icon, active }) {
  return (
    <Link
      href={href}
      className={[
        'relative flex items-center gap-2 min-h-8 rounded-md px-2 py-1.5 text-[13px] font-medium',
        active
          ? 'bg-[var(--paper-2)] text-[var(--ink)]'
          : 'text-[var(--ink-soft)] hover:bg-[var(--paper-2)]',
      ].join(' ')}
    >
      <span className="h-4 w-4 grid place-items-center shrink-0">{icon}</span>
      <span className="truncate">{label}</span>
    </Link>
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
