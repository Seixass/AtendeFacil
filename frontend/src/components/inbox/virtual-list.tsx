'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * Lista com linhas de altura fixa que só renderiza as visíveis (+ margem).
 * Usada quando há muitos itens; abaixo do limite o chamador renderiza tudo normalmente.
 */
export function VirtualList<T>({
  items,
  rowHeight,
  overscan = 6,
  getKey,
  renderRow,
  footer,
  className,
  label,
}: {
  items: T[];
  rowHeight: number;
  overscan?: number;
  getKey: (item: T) => string;
  renderRow: (item: T) => ReactNode;
  footer?: ReactNode;
  className?: string;
  label: string;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [height, setHeight] = useState(600);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setHeight(el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const end = Math.min(items.length, Math.ceil((scrollTop + height) / rowHeight) + overscan);

  return (
    <ul
      ref={ref}
      aria-label={label}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      className={className}
    >
      <li aria-hidden="true" style={{ height: start * rowHeight }} />
      {items.slice(start, end).map((item) => (
        <li key={getKey(item)} style={{ height: rowHeight }}>
          {renderRow(item)}
        </li>
      ))}
      <li aria-hidden="true" style={{ height: (items.length - end) * rowHeight }} />
      {footer && <li>{footer}</li>}
    </ul>
  );
}
