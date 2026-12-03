/** Regras puras de seleção de automação (sem acesso a banco). */

export interface MatchableAutomation {
  id: string;
  trigger: 'FIRST_MESSAGE' | 'KEYWORD' | 'ANY_MESSAGE';
  triggerValue: string | null;
  priority: number;
  createdAt: Date;
}

/** minúsculas, sem acentos e sem pontuação: "Olá, Preço?!" -> "ola preco" */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchesKeyword(message: string, keywords: string | null): boolean {
  const msg = ` ${normalize(message)} `;
  return (keywords ?? '')
    .split(',')
    .map(normalize)
    .filter(Boolean)
    .some((k) => msg.includes(` ${k} `));
}

/** Primeira automação (menor prioridade numérica; empate pela mais antiga) que casa. */
export function pickAutomation<T extends MatchableAutomation>(
  automations: T[],
  input: { text: string | null; isFirstMessage: boolean },
): T | undefined {
  const ordered = [...automations].sort(
    (a, b) => a.priority - b.priority || a.createdAt.getTime() - b.createdAt.getTime(),
  );
  return ordered.find((a) => {
    switch (a.trigger) {
      case 'ANY_MESSAGE':
        return true;
      case 'FIRST_MESSAGE':
        return input.isFirstMessage;
      case 'KEYWORD':
        return input.text !== null && matchesKeyword(input.text, a.triggerValue);
    }
  });
}
