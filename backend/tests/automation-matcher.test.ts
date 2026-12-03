import { describe, expect, it } from 'vitest';
import {
  matchesKeyword,
  normalize,
  pickAutomation,
} from '../src/modules/automations/automation.matcher';
import {
  createAutomationSchema,
  updateAutomationSchema,
} from '../src/modules/automations/automation.schemas';

describe('normalize / matchesKeyword', () => {
  it('ignora acentos, caixa e pontuação', () => {
    expect(normalize('  Olá, PREÇO?! ')).toBe('ola preco');
    expect(matchesKeyword('Qual o PREÇO?', 'preço')).toBe(true);
    expect(matchesKeyword('qual o preco', 'Preço, valor')).toBe(true);
  });
  it('exige palavra inteira', () => {
    expect(matchesKeyword('empresa', 'preço,mesa')).toBe(false);
    expect(matchesKeyword('1', '1')).toBe(true);
    expect(matchesKeyword('opção 12', '1')).toBe(false);
  });
  it('aceita frase e não casa com palavras-chave vazias', () => {
    expect(matchesKeyword('quero agendar horário amanhã', 'agendar horario')).toBe(true);
    expect(matchesKeyword('qualquer coisa', ' , ')).toBe(false);
    expect(matchesKeyword('qualquer coisa', null)).toBe(false);
  });
});

describe('pickAutomation', () => {
  const t = (n: number) => new Date(2026, 0, n);
  const mk = (
    id: string,
    trigger: 'FIRST_MESSAGE' | 'KEYWORD' | 'ANY_MESSAGE',
    priority: number,
    triggerValue: string | null = null,
    day = 1,
  ) => ({
    id,
    trigger,
    priority,
    triggerValue,
    createdAt: t(day),
  });

  it('escolhe a de menor prioridade numérica e desempata pela mais antiga', () => {
    const list = [
      mk('b', 'ANY_MESSAGE', 50, null, 2),
      mk('a', 'ANY_MESSAGE', 50, null, 1),
      mk('c', 'ANY_MESSAGE', 10, null, 3),
    ];
    expect(pickAutomation(list, { text: 'x', isFirstMessage: false })?.id).toBe('c');
    expect(pickAutomation(list.slice(0, 2), { text: 'x', isFirstMessage: false })?.id).toBe('a');
  });
  it('respeita cada gatilho', () => {
    const list = [mk('first', 'FIRST_MESSAGE', 1), mk('kw', 'KEYWORD', 2, 'preço')];
    expect(pickAutomation(list, { text: 'oi', isFirstMessage: true })?.id).toBe('first');
    expect(pickAutomation(list, { text: 'oi', isFirstMessage: false })).toBeUndefined();
    expect(pickAutomation(list, { text: 'preço?', isFirstMessage: false })?.id).toBe('kw');
    expect(pickAutomation(list, { text: null, isFirstMessage: false })).toBeUndefined();
  });
});

describe('validação de automações', () => {
  const actions = [{ type: 'send_message', text: 'Olá' }];
  it('KEYWORD exige palavra-chave; outros gatilhos não aceitam', () => {
    expect(
      createAutomationSchema.safeParse({ name: 'Preço', trigger: 'KEYWORD', actions }).success,
    ).toBe(false);
    expect(
      createAutomationSchema.safeParse({
        name: 'Preço',
        trigger: 'KEYWORD',
        triggerValue: 'preço',
        actions,
      }).success,
    ).toBe(true);
    expect(
      createAutomationSchema.safeParse({
        name: 'Boas-vindas',
        trigger: 'FIRST_MESSAGE',
        triggerValue: 'x',
        actions,
      }).success,
    ).toBe(false);
  });
  it('valida ações', () => {
    const base = { name: 'Teste', trigger: 'ANY_MESSAGE' };
    expect(createAutomationSchema.safeParse({ ...base, actions: [] }).success).toBe(false);
    expect(
      createAutomationSchema.safeParse({ ...base, actions: [{ type: 'rm_rf' }] }).success,
    ).toBe(false);
    expect(
      createAutomationSchema.safeParse({
        ...base,
        actions: [{ type: 'send_options', text: 'Escolha', options: ['só uma'] }],
      }).success,
    ).toBe(false);
    expect(
      createAutomationSchema.safeParse({
        ...base,
        actions: [{ type: 'handoff' }, { type: 'close' }],
      }).success,
    ).toBe(true);
  });
  it('PATCH exige trigger junto com triggerValue', () => {
    expect(updateAutomationSchema.safeParse({ triggerValue: 'x' }).success).toBe(false);
    expect(updateAutomationSchema.safeParse({ isActive: false }).success).toBe(true);
  });
});
