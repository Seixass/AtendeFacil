'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';

const NAV: { href: string; label: string; managersOnly?: boolean }[] = [
  { href: '/dashboard', label: 'Painel' },
  { href: '/inbox', label: 'Atendimento' },
  { href: '/automations', label: 'Automações' },
  { href: '/contacts', label: 'Contatos' },
  { href: '/reports', label: 'Relatórios', managersOnly: true },
  { href: '/settings', label: 'Configurações' },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !session) router.replace('/login');
  }, [loading, session, router]);

  if (loading || !session) {
    return <div className="grid min-h-screen place-items-center text-muted">Carregando…</div>;
  }

  return (
    <div className="flex h-screen flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-3 sm:gap-6">
          <span className="hidden text-lg font-bold text-success sm:inline">AtendeFácil</span>
          <nav className="flex gap-1 overflow-x-auto" aria-label="Principal">
            {NAV.filter((i) => !i.managersOnly || session.role !== 'AGENT').map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={pathname.startsWith(item.href) ? 'page' : undefined}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium sm:px-3 ${
                  pathname.startsWith(item.href)
                    ? 'bg-accent-soft text-success'
                    : 'text-muted hover:bg-surface-2'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-muted lg:inline">
            {session.tenant.name} · {session.user.name}
          </span>
          <Button
            variant="secondary"
            onClick={async () => {
              await logout();
              router.replace('/login');
            }}
          >
            Sair
          </Button>
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
