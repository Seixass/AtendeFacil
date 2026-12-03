'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button, Drawer, Icon, IconButton, cx } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { RealtimeBanner } from '@/components/realtime-banner';
import { useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { RealtimeProvider } from '@/lib/realtime';
import { getTheme, setTheme, type Theme } from '@/lib/theme';

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  managersOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: '/dashboard', label: t.nav.dashboard, icon: 'panel' },
  { href: '/inbox', label: t.nav.inbox, icon: 'chat' },
  { href: '/automations', label: t.nav.automations, icon: 'zap' },
  { href: '/contacts', label: t.nav.contacts, icon: 'users' },
  { href: '/reports', label: t.nav.reports, icon: 'chart', managersOnly: true },
  { href: '/settings', label: t.nav.settings, icon: 'settings' },
];

const COLLAPSE_KEY = 'af-sidebar-collapsed';

function NavLinks({
  items,
  collapsed,
  pathname,
  onNavigate,
}: {
  items: NavItem[];
  collapsed: boolean;
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label={t.nav.main} className="flex flex-col gap-1">
      {items.map((item) => {
        const active = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            title={collapsed ? item.label : undefined}
            className={cx(
              'flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-(--dur-fast)',
              collapsed && 'justify-center px-0',
              active
                ? 'bg-accent-soft text-success'
                : 'text-muted hover:bg-surface-2 hover:text-fg',
            )}
          >
            <Icon name={item.icon} />
            <span className={collapsed ? 'sr-only' : ''}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setThemeState] = useState<Theme>('dark');

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1');
    setThemeState(getTheme());
  }, []);

  useEffect(() => {
    if (!loading && !session) router.replace('/login');
  }, [loading, session, router]);

  // Fecha o menu móvel ao navegar.
  useEffect(() => setMobileOpen(false), [pathname]);

  if (loading || !session) {
    return (
      <div className="grid min-h-screen place-items-center text-muted">{t.common.loading}</div>
    );
  }

  const items = NAV.filter((i) => !i.managersOnly || session.role !== 'AGENT');
  const toggleCollapse = () =>
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });
  const toggleTheme = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setThemeState(next);
  };

  const footer = (
    <div className={cx('flex items-center gap-1', collapsed ? 'flex-col' : 'justify-between')}>
      <IconButton
        icon={theme === 'dark' ? 'sun' : 'moon'}
        label={theme === 'dark' ? t.nav.themeToLight : t.nav.themeToDark}
        onClick={toggleTheme}
      />
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
          await logout();
          router.replace('/login');
        }}
      >
        {t.nav.logout}
      </Button>
    </div>
  );

  return (
    <RealtimeProvider>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg"
      >
        {t.nav.skip}
      </a>
      <div className="flex h-dvh">
        {/* Desktop: barra lateral recolhível */}
        <aside
          className={cx(
            'hidden shrink-0 flex-col gap-4 border-r border-line bg-surface/80 p-3 backdrop-blur transition-[width] duration-(--dur-base) md:flex',
            collapsed ? 'w-16' : 'w-56',
          )}
        >
          <div
            className={cx('flex items-center', collapsed ? 'justify-center' : 'justify-between')}
          >
            {!collapsed && (
              <span className="px-1 text-lg font-bold text-success">{t.app.name}</span>
            )}
            <IconButton
              icon="panelLeft"
              label={collapsed ? t.nav.expand : t.nav.collapse}
              aria-expanded={!collapsed}
              onClick={toggleCollapse}
            />
          </div>
          <div className="flex-1">
            <NavLinks items={items} collapsed={collapsed} pathname={pathname} />
          </div>
          {!collapsed && (
            <p
              className="truncate px-1 text-xs text-muted"
              title={`${session.tenant.name} · ${session.user.name}`}
            >
              {session.tenant.name}
              <br />
              {session.user.name}
            </p>
          )}
          {footer}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile: barra superior com menu */}
          <header className="flex items-center justify-between gap-2 border-b border-line bg-surface/80 px-2 py-1 backdrop-blur md:hidden">
            <IconButton icon="menu" label={t.nav.openMenu} onClick={() => setMobileOpen(true)} />
            <span className="font-bold text-success">{t.app.name}</span>
            <IconButton
              icon={theme === 'dark' ? 'sun' : 'moon'}
              label={theme === 'dark' ? t.nav.themeToLight : t.nav.themeToDark}
              onClick={toggleTheme}
            />
          </header>
          <RealtimeBanner />
          <main id="conteudo" tabIndex={-1} className="min-h-0 flex-1 outline-none">
            {children}
          </main>
        </div>
      </div>

      {/* Menu móvel como gaveta de navegação */}
      <MobileNav
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        items={items}
        pathname={pathname}
        footer={footer}
        who={`${session.tenant.name} · ${session.user.name}`}
      />
    </RealtimeProvider>
  );
}

function MobileNav({
  open,
  onClose,
  items,
  pathname,
  footer,
  who,
}: {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  pathname: string;
  footer: React.ReactNode;
  who: string;
}) {
  return (
    <Drawer open={open} onClose={onClose} title={t.app.name}>
      <div className="flex min-h-[60dvh] flex-col gap-4">
        <p className="text-sm text-muted">{who}</p>
        <div className="flex-1">
          <NavLinks items={items} collapsed={false} pathname={pathname} onNavigate={onClose} />
        </div>
        {footer}
      </div>
    </Drawer>
  );
}
