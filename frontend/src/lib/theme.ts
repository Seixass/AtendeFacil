export type Theme = 'dark' | 'light';
const KEY = 'af-theme';

/** Executa no <head>: lê a preferência salva (padrão: escuro) e marca o <html>. */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${KEY}');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){document.documentElement.dataset.theme='dark'}`;

export const getTheme = (): Theme =>
  document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* armazenamento indisponível: vale só nesta sessão */
  }
}
