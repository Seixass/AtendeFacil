'use client';

import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button, IconButton } from './button';
import { cx } from './cx';

/**
 * Base de Modal e Drawer sobre <dialog>: showModal() já prende o foco, fecha com Esc
 * e devolve o foco ao elemento que abriu. O clique no fundo também fecha.
 */
function DialogShell({
  open,
  onClose,
  title,
  children,
  className,
  panelClassName,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className: string;
  panelClassName?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cx(
        'bg-transparent p-0 text-fg backdrop:bg-black/60 backdrop:backdrop-blur-sm',
        className,
      )}
    >
      {open && (
        <div
          className={cx(
            'flex max-h-full flex-col border border-line bg-surface shadow-float',
            panelClassName,
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 id={titleId} className="font-semibold">
              {title}
            </h2>
            <IconButton icon="x" label="Fechar" onClick={onClose} />
          </div>
          <div className="overflow-y-auto p-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

export function Modal(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <DialogShell
      {...props}
      className="af-fade-in m-auto w-[min(32rem,calc(100%-2rem))]"
      panelClassName="rounded-lg"
    />
  );
}

/** Painel lateral (detalhes do contato). Em telas pequenas ocupa a largura toda. */
export function Drawer(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <DialogShell
      {...props}
      className="af-drawer m-0 ml-auto h-dvh max-h-none w-full max-w-sm"
      panelClassName="h-full"
    />
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm text-muted">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
