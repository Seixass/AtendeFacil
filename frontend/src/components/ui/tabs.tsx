'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';
import { cx } from './cx';

export interface TabItem<T extends string> {
  value: T;
  label: string;
  /** Contador opcional ao lado do rótulo. */
  count?: number;
}

/** Abas acessíveis (role=tablist): setas esquerda/direita, Home e End. Conteúdo via `children`. */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  children,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  children?: ReactNode;
}) {
  const base = useId();
  const idx = items.findIndex((i) => i.value === value);

  function onKeyDown(e: React.KeyboardEvent) {
    const last = items.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? (idx + 1) % items.length
        : e.key === 'ArrowLeft'
          ? (idx - 1 + items.length) % items.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next]!.value);
    document.getElementById(`${base}-${items[next]!.value}`)?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-line"
      >
        {items.map((it) => {
          const active = it.value === value;
          return (
            <button
              key={it.value}
              id={`${base}-${it.value}`}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls={`${base}-panel`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(it.value)}
              className={cx(
                'min-h-10 shrink-0 border-b-2 px-3 text-sm font-medium transition-colors duration-(--dur-fast)',
                active ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
              )}
            >
              {it.label}
              {it.count !== undefined && (
                <span className="ml-1.5 text-xs text-muted">{it.count}</span>
              )}
            </button>
          );
        })}
      </div>
      {children !== undefined && (
        <div
          id={`${base}-panel`}
          role="tabpanel"
          aria-labelledby={`${base}-${value}`}
          className="af-fade-in pt-4"
        >
          {children}
        </div>
      )}
    </div>
  );
}
