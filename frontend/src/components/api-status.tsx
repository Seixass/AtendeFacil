'use client';

import { useEffect, useState } from 'react';
import { fetchHealth } from '@/lib/api';

type State = 'checking' | 'online' | 'offline';

export function ApiStatus() {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then(() => setState('online'))
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) setState('offline');
      });
    return () => controller.abort();
  }, []);

  const styles: Record<State, string> = {
    checking: 'bg-slate-100 text-slate-600',
    online: 'bg-emerald-100 text-emerald-800',
    offline: 'bg-red-100 text-red-800',
  };
  const labels: Record<State, string> = {
    checking: 'Verificando API…',
    online: 'API online',
    offline: 'API indisponível',
  };

  return (
    <span
      role="status"
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${styles[state]}`}
    >
      {labels[state]}
    </span>
  );
}
