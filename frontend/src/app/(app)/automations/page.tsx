'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorBanner, Field } from '@/components/ui';
import { api, errorMessage, post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { formatWhen } from '@/lib/format';
import type {
  Automation,
  AutomationAction,
  AutomationExecution,
  AutomationTrigger,
} from '@/lib/types';

const TRIGGER_LABEL: Record<AutomationTrigger, string> = {
  FIRST_MESSAGE: 'Primeira mensagem do cliente',
  KEYWORD: 'Palavra-chave',
  ANY_MESSAGE: 'Qualquer mensagem',
};
const ACTION_LABEL: Record<AutomationAction['type'], string> = {
  send_message: 'Enviar mensagem',
  send_options: 'Apresentar opções',
  handoff: 'Encaminhar para atendente',
  close: 'Encerrar atendimento',
};
const EXEC_LABEL = { SUCCESS: 'Sucesso', FAILED: 'Falhou', SKIPPED: 'Ignorada' } as const;

/** Estado de edição de uma ação (opções em um textarea, uma por linha). */
interface ActionDraft {
  type: AutomationAction['type'];
  text: string;
  options: string;
}

function toAction(d: ActionDraft): AutomationAction {
  const text = d.text.trim();
  switch (d.type) {
    case 'send_message':
      return { type: 'send_message', text };
    case 'send_options':
      return {
        type: 'send_options',
        text,
        options: d.options
          .split('\n')
          .map((o) => o.trim())
          .filter(Boolean),
      };
    case 'handoff':
      return text ? { type: 'handoff', text } : { type: 'handoff' };
    case 'close':
      return text ? { type: 'close', text } : { type: 'close' };
  }
}

const emptyAction = (): ActionDraft => ({ type: 'send_message', text: '', options: '' });
const summary = (a: AutomationAction) =>
  `${ACTION_LABEL[a.type]}${'text' in a && a.text ? `: “${a.text}”` : ''}${a.type === 'send_options' ? ` (${a.options.length} opções)` : ''}`;

export default function AutomationsPage() {
  const { session } = useAuth();
  const canManage = session?.role === 'OWNER' || session?.role === 'ADMIN';
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [executions, setExecutions] = useState<AutomationExecution[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('FIRST_MESSAGE');
  const [keywords, setKeywords] = useState('');
  const [priority, setPriority] = useState(100);
  const [drafts, setDrafts] = useState<ActionDraft[]>([emptyAction()]);

  const load = useCallback(async () => {
    try {
      const [a, e] = await Promise.all([
        api<{ automations: Automation[] }>('/automations'),
        api<{ executions: AutomationExecution[] }>('/automations/executions'),
      ]);
      setAutomations(a.automations);
      setExecutions(e.executions);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const patchDraft = (i: number, patch: Partial<ActionDraft>) =>
    setDrafts((d) => d.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await post('/automations', {
        name,
        trigger,
        triggerValue: trigger === 'KEYWORD' ? keywords : undefined,
        priority,
        actions: drafts.map(toAction),
      });
      setName('');
      setKeywords('');
      setDrafts([emptyAction()]);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function toggle(a: Automation) {
    setError(null);
    try {
      await api(`/automations/${a.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !a.isActive }),
      });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove(a: Automation) {
    setError(null);
    try {
      await api(`/automations/${a.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="mx-auto h-full max-w-3xl space-y-6 overflow-y-auto p-6">
      <h1 className="text-xl font-bold">Automações</h1>
      <p className="text-sm text-slate-600">
        Regras que respondem automaticamente enquanto a conversa está no modo automático. A primeira
        regra ativa (menor prioridade) que combinar com a mensagem é executada.
      </p>
      <ErrorBanner message={error} />

      <Card className="p-0">
        <ul className="divide-y divide-slate-100">
          {automations.map((a) => (
            <li key={a.id} className="space-y-1 px-5 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="font-medium">{a.name}</span>{' '}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${a.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}
                  >
                    {a.isActive ? 'Ativa' : 'Inativa'}
                  </span>
                </div>
                {canManage && (
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => void toggle(a)}>
                      {a.isActive ? 'Desativar' : 'Ativar'}
                    </Button>
                    <Button variant="danger" onClick={() => void remove(a)}>
                      Excluir
                    </Button>
                  </div>
                )}
              </div>
              <p className="text-slate-600">
                {TRIGGER_LABEL[a.trigger]}
                {a.triggerValue ? ` (${a.triggerValue})` : ''} · prioridade {a.priority}
              </p>
              <ul className="list-disc pl-5 text-slate-600">
                {a.actions.map((act, i) => (
                  <li key={i}>{summary(act)}</li>
                ))}
              </ul>
            </li>
          ))}
          {automations.length === 0 && (
            <li className="px-5 py-6 text-center text-sm text-slate-500">
              Nenhuma automação criada.
            </li>
          )}
        </ul>
      </Card>

      {canManage && (
        <Card>
          <h2 className="mb-3 font-semibold">Nova automação</h2>
          <form onSubmit={create} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Nome"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Field
                label="Prioridade (menor = primeiro)"
                type="number"
                min={1}
                max={10000}
                required
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
              />
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">Quando</span>
                <select
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value as AutomationTrigger)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  {(Object.keys(TRIGGER_LABEL) as AutomationTrigger[]).map((t) => (
                    <option key={t} value={t}>
                      {TRIGGER_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              {trigger === 'KEYWORD' && (
                <Field
                  label="Palavras-chave (separadas por vírgula)"
                  placeholder="preço, valor, 2"
                  required
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                />
              )}
            </div>

            <div className="space-y-3">
              {drafts.map((d, i) => (
                <fieldset key={i} className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-medium text-slate-500">Ação {i + 1}</legend>
                  <div className="flex gap-2">
                    <select
                      aria-label={`Tipo da ação ${i + 1}`}
                      value={d.type}
                      onChange={(e) =>
                        patchDraft(i, { type: e.target.value as ActionDraft['type'] })
                      }
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {(Object.keys(ACTION_LABEL) as AutomationAction['type'][]).map((t) => (
                        <option key={t} value={t}>
                          {ACTION_LABEL[t]}
                        </option>
                      ))}
                    </select>
                    {drafts.length > 1 && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setDrafts((x) => x.filter((_, idx) => idx !== i))}
                      >
                        Remover
                      </Button>
                    )}
                  </div>
                  <textarea
                    aria-label={`Texto da ação ${i + 1}`}
                    value={d.text}
                    onChange={(e) => patchDraft(i, { text: e.target.value })}
                    required={d.type === 'send_message' || d.type === 'send_options'}
                    maxLength={1000}
                    rows={2}
                    placeholder={
                      d.type === 'handoff' || d.type === 'close'
                        ? 'Mensagem (opcional)'
                        : 'Mensagem para o cliente'
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  {d.type === 'send_options' && (
                    <textarea
                      aria-label={`Opções da ação ${i + 1}`}
                      value={d.options}
                      onChange={(e) => patchDraft(i, { options: e.target.value })}
                      required
                      rows={3}
                      placeholder={'Uma opção por linha (mínimo 2)\nAgendar horário\nVer preços'}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  )}
                </fieldset>
              ))}
              {drafts.length < 10 && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setDrafts((d) => [...d, emptyAction()])}
                >
                  Adicionar ação
                </Button>
              )}
            </div>
            <Button type="submit">Criar automação</Button>
          </form>
        </Card>
      )}

      <Card className="p-0">
        <h2 className="border-b border-slate-100 px-5 py-3 font-semibold">Últimas execuções</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {executions.map((x) => (
            <li key={x.id} className="flex items-center justify-between px-5 py-2">
              <span>
                {x.automation.name} · {EXEC_LABEL[x.status]}
                {x.error && <span className="text-red-600"> · {x.error}</span>}
              </span>
              <span className="text-slate-500">{formatWhen(x.createdAt)}</span>
            </li>
          ))}
          {executions.length === 0 && (
            <li className="px-5 py-4 text-center text-slate-500">Nenhuma execução ainda.</li>
          )}
        </ul>
      </Card>
    </div>
  );
}
