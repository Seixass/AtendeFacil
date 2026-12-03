'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui';
import { t } from '@/lib/i18n';
import { useRealtime } from '@/lib/realtime';

/** Avisa quando o tempo real cai; o navegador reconecta sozinho. Confirma o retorno por alguns segundos. */
export function RealtimeBanner() {
  const { state } = useRealtime();
  const [recovered, setRecovered] = useState(false);
  const wasDown = useRef(false);

  useEffect(() => {
    if (state === 'reconnecting') {
      wasDown.current = true;
      setRecovered(false);
    } else if (state === 'open' && wasDown.current) {
      wasDown.current = false;
      setRecovered(true);
      const id = setTimeout(() => setRecovered(false), 3000);
      return () => clearTimeout(id);
    }
  }, [state]);

  if (state === 'reconnecting') {
    return (
      <div
        role="status"
        className="flex items-center gap-2 bg-warning-soft px-4 py-2 text-sm text-warning"
      >
        <Icon name="wifiOff" size={16} />
        {t.realtime.reconnecting}
      </div>
    );
  }
  if (recovered) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 bg-accent-soft px-4 py-2 text-sm text-success"
      >
        <Icon name="check" size={16} />
        {t.realtime.reconnected}
      </div>
    );
  }
  return null;
}
