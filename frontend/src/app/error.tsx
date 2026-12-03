'use client';

import { Button } from '@/components/ui';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-bold">Algo deu errado</h1>
      <p className="text-slate-600">Ocorreu um erro inesperado. Tente novamente.</p>
      <Button onClick={reset}>Tentar novamente</Button>
    </main>
  );
}
