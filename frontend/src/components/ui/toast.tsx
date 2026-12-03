'use client';

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { IconButton } from './button';
import { cx } from './cx';
import { Icon, type IconName } from './icons';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

const ICON: Record<ToastTone, IconName> = { success: 'check', error: 'alert', info: 'info' };
const COLOR: Record<ToastTone, string> = {
  success: 'text-success',
  error: 'text-danger',
  info: 'text-info',
};

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const Ctx = createContext<ToastApi | null>(null);

/** Região aria-live: leitores de tela anunciam cada aviso sem roubar o foco. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (tone: ToastTone, message: string) => {
      const id = nextId.current++;
      setItems((l) => [...l.slice(-3), { id, tone, message }]);
      // Erros ficam mais tempo na tela.
      setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 4000);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m),
    }),
    [push],
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        role="status"
        className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex flex-col items-center gap-2 md:inset-x-auto md:right-4 md:bottom-4 md:items-end"
      >
        {items.map((t) => (
          <div
            key={t.id}
            className="af-toast pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-md border border-line bg-surface p-3 text-sm shadow-float"
          >
            <span className={cx('mt-0.5', COLOR[t.tone])}>
              <Icon name={ICON[t.tone]} size={16} />
            </span>
            <p className="min-w-0 flex-1 break-words">{t.message}</p>
            <IconButton
              icon="x"
              label="Dispensar aviso"
              className="-m-2 size-8"
              onClick={() => dismiss(t.id)}
            />
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast fora do ToastProvider');
  return ctx;
}
