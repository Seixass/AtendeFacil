'use client';

import { notFound } from 'next/navigation';
import { useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  Dropdown,
  EmptyState,
  ErrorBanner,
  Icon,
  IconButton,
  Input,
  Modal,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  Tooltip,
  useToast,
} from '@/components/ui';
import type { IconName } from '@/components/ui';
import { MODE_VIEW, ModeBadge } from '@/components/inbox/mode-badge';
import { getTheme, setTheme } from '@/lib/theme';
import type { ConversationStatus } from '@/lib/types';

const TOKENS = [
  'bg',
  'surface',
  'surface-2',
  'fg',
  'muted',
  'accent',
  'success',
  'warning',
  'danger',
  'info',
];
const ICONS: IconName[] = [
  'bot',
  'user',
  'clock',
  'check',
  'checks',
  'alert',
  'send',
  'search',
  'lock',
  'wifiOff',
  'chat',
  'zap',
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

/** Catálogo interno de componentes e estados. Só existe em desenvolvimento. */
export default function UiCatalog() {
  if (process.env.NODE_ENV === 'production') notFound();
  const toast = useToast();
  const [modal, setModal] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a');

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-bold">Catálogo de UI</h1>
      <p className="text-sm text-muted">
        Use o botão do menu para alternar tema escuro/claro e confira os dois. Rota interna:
        indisponível em produção.
      </p>

      <Section title="Tokens de cor">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {TOKENS.map((t) => (
            <div key={t} className="rounded-md border border-line p-2 text-xs">
              <div
                className="mb-1 h-8 rounded-sm border border-line"
                style={{ background: `var(--${t})` }}
              />
              {t}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Botões">
        <div className="flex flex-wrap items-center gap-2">
          <Button>Primário</Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="danger">Perigo</Button>
          <Button disabled>Desativado</Button>
          <Button loading>Carregando</Button>
          <Button size="sm">Pequeno</Button>
          <Button size="lg">Grande (48px)</Button>
          <IconButton icon="send" label="Enviar" variant="secondary" />
        </div>
      </Section>

      <Section title="Campos">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nome" placeholder="Maria" hint="Texto de ajuda" />
          <Input label="E-mail" defaultValue="invalido" error="Informe um e-mail válido" />
          <Select label="Situação" defaultValue="BOT">
            <option value="BOT">Robô</option>
            <option value="WITH_AGENT">Atendente</option>
          </Select>
          <Textarea label="Mensagem" rows={3} />
          <Input label="Desativado" disabled defaultValue="somente leitura" />
        </div>
      </Section>

      <Section title="Selos de modo (cor + ícone + texto)">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(MODE_VIEW) as ConversationStatus[]).map((s) => (
            <ModeBadge key={s} status={s} />
          ))}
          <Badge tone="danger" icon="alert">
            Falhou
          </Badge>
          <Badge>Neutro</Badge>
          <Avatar name="Maria Souza" />
        </div>
      </Section>

      <Section title="Ícones">
        <div className="flex flex-wrap gap-3 text-muted">
          {ICONS.map((i) => (
            <span key={i} title={i}>
              <Icon name={i} size={22} />
            </span>
          ))}
        </div>
      </Section>

      <Section title="Abas">
        <Tabs
          label="Exemplo"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'a', label: 'Primeira', count: 3 },
            { value: 'b', label: 'Segunda' },
            { value: 'c', label: 'Terceira' },
          ]}
        >
          <p className="text-sm text-muted">
            Conteúdo da aba {tab.toUpperCase()}. Use as setas ← → para navegar.
          </p>
        </Tabs>
      </Section>

      <Section title="Sobreposições">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setModal(true)}>
            Modal
          </Button>
          <Button variant="secondary" onClick={() => setDrawer(true)}>
            Gaveta
          </Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Confirmação
          </Button>
          <Dropdown
            label="Mais ações"
            items={[
              { label: 'Editar', onSelect: () => toast.info('Editar') },
              { label: 'Excluir', danger: true, onSelect: () => toast.error('Excluído') },
            ]}
          />
          <Tooltip text="Dica ao passar o mouse ou focar">
            <Button variant="ghost">Tooltip</Button>
          </Tooltip>
        </div>
        <Modal open={modal} onClose={() => setModal(false)} title="Modal de exemplo">
          <p className="text-sm text-muted">O foco fica preso aqui; Esc fecha.</p>
        </Modal>
        <Drawer open={drawer} onClose={() => setDrawer(false)} title="Gaveta de exemplo">
          <p className="text-sm text-muted">Painel lateral para detalhes.</p>
        </Drawer>
        <ConfirmDialog
          open={confirm}
          danger
          title="Excluir tudo?"
          message="Esta ação não pode ser desfeita."
          confirmLabel="Excluir"
          onConfirm={() => setConfirm(false)}
          onCancel={() => setConfirm(false)}
        />
      </Section>

      <Section title="Avisos (toast)">
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => toast.success('Salvo com sucesso.')}>
            Sucesso
          </Button>
          <Button variant="secondary" onClick={() => toast.error('Não foi possível salvar.')}>
            Erro
          </Button>
          <Button variant="secondary" onClick={() => toast.info('Informação.')}>
            Info
          </Button>
        </div>
      </Section>

      <Section title="Estados de tela">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 rounded-md border border-line p-3">
            <p className="text-xs font-medium text-muted">Carregando</p>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="rounded-md border border-line">
            <EmptyState
              title="Nada por aqui"
              description="Quando houver dados, eles aparecem aqui."
              action={<Button variant="secondary">Ação sugerida</Button>}
            />
          </div>
          <div className="space-y-2 rounded-md border border-line p-3">
            <p className="text-xs font-medium text-muted">Erro com nova tentativa</p>
            <ErrorBanner
              message="Não foi possível carregar."
              onRetry={() => toast.info('Tentando de novo…')}
            />
          </div>
        </div>
      </Section>
    </div>
  );
}
