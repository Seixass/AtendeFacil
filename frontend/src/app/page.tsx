'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ApiStatus } from '@/components/api-status';
import { useAuth } from '@/lib/auth';

export default function Home() {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && session) router.replace('/dashboard');
  }, [loading, session, router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">AtendeFácil</h1>
      <p className="text-lg text-slate-600">
        Atendimento e automação de conversas pelo WhatsApp para a sua empresa.
      </p>
      <div className="flex gap-3">
        <Link
          href="/login"
          className="rounded-lg bg-emerald-600 px-5 py-2.5 font-medium text-white hover:bg-emerald-700"
        >
          Entrar
        </Link>
        <Link
          href="/register"
          className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 font-medium hover:bg-slate-50"
        >
          Criar conta
        </Link>
      </div>
      <ApiStatus />
    </main>
  );
}
