import type { ButtonHTMLAttributes, Ref } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './icons';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg hover:brightness-110',
  secondary: 'border border-line bg-surface-2 text-fg hover:bg-line',
  ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
  danger: 'border border-danger/40 bg-danger-soft text-danger hover:bg-danger/20',
};
const SIZE: Record<Size, string> = {
  sm: 'min-h-8 px-3 text-xs',
  md: 'min-h-10 px-4 text-sm',
  lg: 'min-h-12 px-5 text-base', // 48px: alvo de toque confortável no celular
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  disabled,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-[background-color,filter,opacity] duration-(--dur-fast) disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Botão só com ícone: `label` é obrigatório (nome acessível + tooltip nativo). */
export function IconButton({
  ref,
  icon,
  label,
  variant = 'ghost',
  className,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  ref?: Ref<HTMLButtonElement>;
  icon: IconName;
  label: string;
  variant?: Variant;
}) {
  return (
    <button
      ref={ref}
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={cx(
        'inline-grid size-10 shrink-0 place-items-center rounded-md transition-[background-color,opacity] duration-(--dur-fast) disabled:opacity-50',
        VARIANT[variant],
        className,
      )}
    >
      <Icon name={icon} />
    </button>
  );
}
