import { ApiStatus } from '@/components/api-status';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">AtendeFácil</h1>
      <p className="text-lg text-slate-600">
        Atendimento e automação de conversas pelo WhatsApp para a sua empresa.
      </p>
      <ApiStatus />
    </main>
  );
}
