'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorBanner, Field } from '@/components/ui';
import { api, errorMessage, post } from '@/lib/api';
import { formatWhen } from '@/lib/format';
import type { Contact } from '@/lib/types';

export default function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({ name: '', waId: '' });
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      setContacts((await api<{ contacts: Contact[] }>(`/contacts?${qs}`)).contacts);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await post('/contacts', { waId: form.waId, name: form.name || undefined });
      setForm({ name: '', waId: '' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="mx-auto h-full max-w-3xl space-y-6 overflow-y-auto p-6">
      <h1 className="text-xl font-bold">Contatos</h1>
      <Card>
        <form onSubmit={add} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field
            label="Nome (opcional)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Field
            label="Telefone com DDI"
            placeholder="5511999990000"
            required
            value={form.waId}
            onChange={(e) => setForm({ ...form, waId: e.target.value })}
          />
          <Button type="submit">Adicionar</Button>
        </form>
      </Card>
      <ErrorBanner message={error} />
      <Field
        label="Buscar"
        placeholder="Nome ou telefone"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <Card className="p-0">
        <ul className="divide-y divide-slate-100">
          {contacts.map((c) => (
            <li key={c.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <span className="font-medium">{c.name ?? 'Sem nome'}</span>
              <span className="text-slate-500">
                {c.waId ? `+${c.waId}` : 'sem telefone (nome de usuário)'} · desde{' '}
                {formatWhen(c.createdAt)}
              </span>
            </li>
          ))}
          {contacts.length === 0 && (
            <li className="px-5 py-6 text-center text-sm text-slate-500">Nenhum contato.</li>
          )}
        </ul>
      </Card>
    </div>
  );
}
