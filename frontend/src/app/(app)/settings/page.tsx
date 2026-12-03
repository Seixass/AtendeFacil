'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  Skeleton,
  Tabs,
  useToast,
} from '@/components/ui';
import { API_URL, api, errorMessage, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { t } from '@/lib/i18n';
import type { Member, PhoneNumber, Role } from '@/lib/types';

const ROLE_LABEL: Record<Role, string> = {
  OWNER: 'Proprietário',
  ADMIN: 'Administrador',
  AGENT: 'Atendente',
};
const EMPTY_WA = { wabaId: '', name: '', phoneNumberId: '', displayPhone: '', accessToken: '' };
const EMPTY_MEMBER = { name: '', email: '', password: '', role: 'AGENT' };

type Tab = 'team' | 'whatsapp';

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label={t.common.loading}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const { session } = useAuth();
  const toast = useToast();
  const canManage = session?.role === 'OWNER' || session?.role === 'ADMIN';
  const [tab, setTab] = useState<Tab>('team');
  const [phones, setPhones] = useState<PhoneNumber[] | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wa, setWa] = useState(EMPTY_WA);
  const [member, setMember] = useState(EMPTY_MEMBER);
  const [saving, setSaving] = useState(false);
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, m] = await Promise.all([
        api<{ phoneNumbers: PhoneNumber[] }>('/whatsapp/phone-numbers'),
        api<{ users: Member[] }>('/users'),
      ]);
      setPhones(p.phoneNumbers);
      setMembers(m.users);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(path: string, body: unknown, reset: () => void, okMessage: string) {
    setSaving(true);
    try {
      await post(path, body);
      reset();
      toast.success(okMessage);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!toRemove) return;
    setRemoving(true);
    try {
      await api(`/users/${toRemove.membershipId}`, { method: 'DELETE' });
      toast.success(`${toRemove.name} foi removido da equipe.`);
      setToRemove(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="mx-auto h-full max-w-3xl space-y-4 overflow-y-auto p-4 sm:p-6">
      <h1 className="text-xl font-bold">{t.nav.settings}</h1>
      <ErrorBanner message={error} onRetry={() => void load()} />

      <Tabs
        label="Configurações"
        value={tab}
        onChange={setTab}
        items={[
          { value: 'team', label: 'Equipe', count: members?.length },
          { value: 'whatsapp', label: 'WhatsApp', count: phones?.length },
        ]}
      >
        {tab === 'team' ? (
          <div className="space-y-4">
            <Card>
              <h2 className="mb-3 font-semibold">Pessoas e papéis</h2>
              {members === null && !error ? (
                <ListSkeleton />
              ) : members?.length === 0 ? (
                <EmptyState icon="users" title="Nenhum membro" />
              ) : (
                <ul className="divide-y divide-line">
                  {members?.map((m) => (
                    <li key={m.membershipId} className="flex items-center gap-3 py-3">
                      <Avatar name={m.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {m.name}
                          {m.id === session?.user.id && (
                            <span className="ml-1 text-xs text-muted">(você)</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted">{m.email}</p>
                      </div>
                      <Badge tone={m.role === 'AGENT' ? 'neutral' : 'accent'}>
                        {ROLE_LABEL[m.role]}
                      </Badge>
                      {canManage && m.role !== 'OWNER' && m.id !== session?.user.id && (
                        <Button variant="danger" size="sm" onClick={() => setToRemove(m)}>
                          Remover
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">
                O papel é definido ao adicionar a pessoa. Convite por e-mail e troca de papel ainda
                não existem no sistema.
              </p>
            </Card>

            {canManage ? (
              <Card>
                <h2 className="mb-3 font-semibold">Adicionar membro</h2>
                <form
                  className="grid gap-3 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit(
                      '/users',
                      member,
                      () => setMember(EMPTY_MEMBER),
                      'Membro adicionado.',
                    );
                  }}
                >
                  <Input
                    label="Nome"
                    required
                    minLength={2}
                    value={member.name}
                    onChange={(e) => setMember({ ...member, name: e.target.value })}
                  />
                  <Input
                    label="E-mail"
                    type="email"
                    required
                    value={member.email}
                    onChange={(e) => setMember({ ...member, email: e.target.value })}
                  />
                  <Input
                    label="Senha inicial"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    hint="Mínimo de 8 caracteres. Repasse à pessoa por um canal seguro."
                    value={member.password}
                    onChange={(e) => setMember({ ...member, password: e.target.value })}
                  />
                  <Select
                    label="Papel"
                    value={member.role}
                    onChange={(e) => setMember({ ...member, role: e.target.value })}
                  >
                    <option value="AGENT">Atendente</option>
                    {session?.role === 'OWNER' && <option value="ADMIN">Administrador</option>}
                  </Select>
                  <div className="sm:col-span-2">
                    <Button type="submit" loading={saving}>
                      Adicionar membro
                    </Button>
                  </div>
                </form>
              </Card>
            ) : (
              <p className="text-sm text-muted">
                Somente administradores podem adicionar ou remover pessoas.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <Card>
              <h2 className="mb-3 font-semibold">Número conectado</h2>
              {phones === null && !error ? (
                <ListSkeleton />
              ) : phones?.length === 0 ? (
                <EmptyState
                  icon="chat"
                  title="Nenhum número conectado"
                  description="Preencha o formulário abaixo com os dados do painel da Meta."
                />
              ) : (
                <ul className="divide-y divide-line">
                  {phones?.map((p) => (
                    <li
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">{p.displayPhone}</p>
                        <p className="truncate text-xs text-muted">
                          {p.whatsappAccount.name} · ID do número {p.metaPhoneNumberId}
                        </p>
                      </div>
                      <Badge
                        tone={p.isActive ? 'accent' : 'warning'}
                        icon={p.isActive ? 'check' : 'alert'}
                      >
                        {p.isActive ? 'Cadastrado e ativo' : 'Inativo'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-muted">
                Este estado indica apenas o cadastro no AtendeFácil. O sistema ainda não confirma o
                token nem a entrega de webhooks junto à Meta.
              </p>
            </Card>

            <Card>
              <h2 className="mb-2 font-semibold">Como conectar</h2>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
                <li>
                  No painel da Meta (WhatsApp → Configuração da API), copie o ID da conta (WABA), o
                  ID do número e o token.
                </li>
                <li>Preencha o formulário abaixo. O token é guardado criptografado.</li>
                <li>
                  Na Meta, configure o webhook com a URL{' '}
                  <code className="rounded-sm bg-surface-2 px-1 text-fg">
                    {API_URL}/webhooks/whatsapp
                  </code>{' '}
                  (precisa ser HTTPS público em produção), o token de verificação do servidor e o
                  campo <code className="rounded-sm bg-surface-2 px-1 text-fg">messages</code>.
                </li>
              </ol>
            </Card>

            {canManage ? (
              <Card>
                <h2 className="mb-3 font-semibold">Conectar número</h2>
                <form
                  className="grid gap-3 sm:grid-cols-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit(
                      '/whatsapp/accounts',
                      wa,
                      () => setWa(EMPTY_WA),
                      'Número conectado.',
                    );
                  }}
                >
                  <Input
                    label="Nome da conta"
                    required
                    value={wa.name}
                    onChange={(e) => setWa({ ...wa, name: e.target.value })}
                  />
                  <Input
                    label="WABA ID"
                    required
                    value={wa.wabaId}
                    onChange={(e) => setWa({ ...wa, wabaId: e.target.value })}
                  />
                  <Input
                    label="Phone number ID"
                    required
                    value={wa.phoneNumberId}
                    onChange={(e) => setWa({ ...wa, phoneNumberId: e.target.value })}
                  />
                  <Input
                    label="Número exibido"
                    placeholder="+1 555 000 0000"
                    required
                    value={wa.displayPhone}
                    onChange={(e) => setWa({ ...wa, displayPhone: e.target.value })}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Token de acesso"
                      type="password"
                      autoComplete="off"
                      required
                      hint="Guardado criptografado; não é exibido de novo."
                      value={wa.accessToken}
                      onChange={(e) => setWa({ ...wa, accessToken: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" loading={saving}>
                      Conectar número
                    </Button>
                  </div>
                </form>
              </Card>
            ) : (
              <p className="text-sm text-muted">Somente administradores podem conectar números.</p>
            )}
          </div>
        )}
      </Tabs>

      <ConfirmDialog
        open={toRemove !== null}
        danger
        busy={removing}
        title="Remover da equipe?"
        message={
          toRemove
            ? `${toRemove.name} perderá o acesso ao AtendeFácil e será desconectado em todos os aparelhos.`
            : ''
        }
        confirmLabel="Remover"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setToRemove(null)}
      />
    </div>
  );
}
