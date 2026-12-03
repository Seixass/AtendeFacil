'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorBanner, Field } from '@/components/ui';
import { api, errorMessage, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { Member, PhoneNumber } from '@/lib/types';

const ROLE_LABEL = { OWNER: 'Proprietário', ADMIN: 'Administrador', AGENT: 'Atendente' } as const;

export default function SettingsPage() {
  const { session } = useAuth();
  const canManage = session?.role === 'OWNER' || session?.role === 'ADMIN';
  const [phones, setPhones] = useState<PhoneNumber[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wa, setWa] = useState({
    wabaId: '',
    name: '',
    phoneNumberId: '',
    displayPhone: '',
    accessToken: '',
  });
  const [member, setMember] = useState({ name: '', email: '', password: '', role: 'AGENT' });

  const load = useCallback(async () => {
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

  async function submit(path: string, body: unknown, reset: () => void) {
    setError(null);
    try {
      await post(path, body);
      reset();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove(membershipId: string) {
    setError(null);
    try {
      await api(`/users/${membershipId}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="mx-auto h-full max-w-3xl space-y-6 overflow-y-auto p-6">
      <h1 className="text-xl font-bold">Configurações</h1>
      <ErrorBanner message={error} />

      <Card>
        <h2 className="mb-3 font-semibold">Número do WhatsApp</h2>
        <ul className="mb-4 space-y-1 text-sm">
          {phones.map((p) => (
            <li key={p.id}>
              <span className="font-medium">{p.displayPhone}</span> · {p.whatsappAccount.name} · ID{' '}
              {p.metaPhoneNumberId}
            </li>
          ))}
          {phones.length === 0 && <li className="text-slate-500">Nenhum número conectado.</li>}
        </ul>
        {canManage ? (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit('/whatsapp/accounts', wa, () =>
                setWa({
                  wabaId: '',
                  name: '',
                  phoneNumberId: '',
                  displayPhone: '',
                  accessToken: '',
                }),
              );
            }}
          >
            <Field
              label="Nome da conta"
              required
              value={wa.name}
              onChange={(e) => setWa({ ...wa, name: e.target.value })}
            />
            <Field
              label="WABA ID"
              required
              value={wa.wabaId}
              onChange={(e) => setWa({ ...wa, wabaId: e.target.value })}
            />
            <Field
              label="Phone number ID"
              required
              value={wa.phoneNumberId}
              onChange={(e) => setWa({ ...wa, phoneNumberId: e.target.value })}
            />
            <Field
              label="Número exibido"
              placeholder="+1 555 000 0000"
              required
              value={wa.displayPhone}
              onChange={(e) => setWa({ ...wa, displayPhone: e.target.value })}
            />
            <div className="sm:col-span-2">
              <Field
                label="Token de acesso (guardado criptografado)"
                type="password"
                autoComplete="off"
                required
                value={wa.accessToken}
                onChange={(e) => setWa({ ...wa, accessToken: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Conectar número</Button>
            </div>
          </form>
        ) : (
          <p className="text-sm text-slate-500">Somente administradores podem conectar números.</p>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Equipe</h2>
        <ul className="mb-4 divide-y divide-slate-100 text-sm">
          {members.map((m) => (
            <li key={m.membershipId} className="flex items-center justify-between py-2">
              <span>
                <span className="font-medium">{m.name}</span> · {m.email} · {ROLE_LABEL[m.role]}
              </span>
              {canManage && m.role !== 'OWNER' && m.id !== session?.user.id && (
                <Button variant="danger" onClick={() => void remove(m.membershipId)}>
                  Remover
                </Button>
              )}
            </li>
          ))}
        </ul>
        {canManage && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submit('/users', member, () =>
                setMember({ name: '', email: '', password: '', role: 'AGENT' }),
              );
            }}
          >
            <Field
              label="Nome"
              required
              minLength={2}
              value={member.name}
              onChange={(e) => setMember({ ...member, name: e.target.value })}
            />
            <Field
              label="E-mail"
              type="email"
              required
              value={member.email}
              onChange={(e) => setMember({ ...member, email: e.target.value })}
            />
            <Field
              label="Senha inicial"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={member.password}
              onChange={(e) => setMember({ ...member, password: e.target.value })}
            />
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">Papel</span>
              <select
                value={member.role}
                onChange={(e) => setMember({ ...member, role: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="AGENT">Atendente</option>
                {session?.role === 'OWNER' && <option value="ADMIN">Administrador</option>}
              </select>
            </label>
            <div className="sm:col-span-2">
              <Button type="submit">Adicionar membro</Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
