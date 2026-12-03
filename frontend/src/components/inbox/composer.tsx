'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, ErrorBanner, Icon } from '@/components/ui';
import { t } from '@/lib/i18n';

const MAX_ROWS_PX = 160;

/** Campo de resposta que cresce com o texto. Enter envia; Shift+Enter quebra a linha. */
export function Composer({
  disabled,
  placeholder,
  windowClosed,
  onSend,
}: {
  disabled: boolean;
  placeholder: string;
  windowClosed: boolean;
  onSend: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_ROWS_PX)}px`;
  }, [text]);

  async function submit() {
    const body = text.trim();
    if (!body || sending || disabled) return;
    setSending(true);
    setError(null);
    setText(''); // otimista: limpa já; restaura se o envio for recusado
    try {
      await onSend(body);
    } catch (err) {
      setText(body);
      setError(err instanceof Error ? err.message : t.inbox.failed);
    } finally {
      setSending(false);
      area.current?.focus();
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-2 border-t border-line bg-surface/80 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
    >
      <ErrorBanner message={error} />
      {windowClosed && (
        <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
          {t.inbox.windowClosed}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={area}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          disabled={disabled}
          rows={1}
          maxLength={4096}
          aria-label={t.inbox.composer}
          aria-describedby="composer-hint"
          placeholder={placeholder}
          className="min-h-12 flex-1 resize-none rounded-md border border-line bg-surface-2 px-3 py-3 text-sm text-fg outline-none placeholder:text-muted focus:border-accent disabled:opacity-60"
        />
        <Button type="submit" size="lg" disabled={disabled || !text.trim()} loading={sending}>
          <Icon name="send" size={16} />
          <span className="hidden sm:inline">{sending ? t.inbox.sending : t.inbox.send}</span>
          <span className="sr-only sm:hidden">{t.inbox.send}</span>
        </Button>
      </div>
      <p id="composer-hint" className="hidden text-xs text-muted sm:block">
        {t.inbox.composerHint}
      </p>
    </form>
  );
}
