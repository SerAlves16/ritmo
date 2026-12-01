import staticEnglish from './language-catalog.js';

export let isEnglish = document.documentElement.lang === 'en-GB';
export let locale = isEnglish ? 'en-GB' : 'pt-PT';

const english = {
  'Horas extra': 'Overtime',
  'Férias': 'Time off',
  'Freelance': 'Freelance',
  'Cria a tua conta': 'Create your account',
  'Entra na tua conta': 'Sign in to your account',
  'Criar conta': 'Create account',
  'Entrar': 'Sign in',
  'Introduz um valor em euros com até duas casas decimais.': 'Enter an amount in euros with up to two decimal places.',
  'O valor máximo é 1 000 000 €.': 'The maximum amount is €1,000,000.',
  'Ocorreu um erro. Tenta novamente.': 'Something went wrong. Please try again.',
  'dia': 'day',
  'dias': 'days',
  ' extra': ' overtime',
  ' reg.': ' entries',
  'Sem projeto': 'No project',
  'Define o valor da hora extra no perfil para completar o total.': 'Set your overtime rate in your profile to complete the estimate.',
  'Há trabalhos freelance sem valor definido.': 'Some freelance entries have no fee or daily rate.',
  'A carregar registos…': 'Loading entries…',
  'Não foi possível carregar os registos.': 'Could not load entries.',
  'Sem registos para este dia.': 'No entries for this day.',
  ' pelo trabalho': ' project fee',
  '/dia': '/day',
  'Sem valor definido': 'No fee or daily rate set',
  'Data': 'Date',
  'De': 'From',
  'O valor fixo é contabilizado no mês em que o trabalho começa.': 'A fixed fee is counted in the month the project starts.',
  'Em branco, aplica {rate} por dia. Um valor fixo entra no mês de início.': 'Leave blank to apply {rate} per day. A fixed fee is counted in the starting month.',
  'Editar registo': 'Edit entry',
  'Novo registo': 'New entry',
  'Eliminar este registo?': 'Delete this entry?',
  'A tua conta e os dados associados foram eliminados.': 'Your account and its associated data were deleted.',
  'Já existe uma conta com esse email. Entra com a tua palavra-passe.': 'An account already uses this email address. Sign in with your password.',
  'O início de sessão com Google foi cancelado ou falhou. Tenta novamente.': 'Google sign-in was cancelled or failed. Please try again.',
  'O início de sessão com Google está temporariamente indisponível.': 'Google sign-in is temporarily unavailable.',
  'Página indisponível.': 'Page unavailable.',
  'Pedido recusado.': 'Request denied.',
  'Introduz um valor válido entre 0 e 1 000 000 €.': 'Enter a valid amount between €0 and €1,000,000.',
  'Confirma o email e usa uma palavra-passe de 8 a 128 caracteres.': 'Check your email address and use a password of 8 to 128 characters.',
  'Já existe uma conta com esse email.': 'An account already uses this email address.',
  'Email ou palavra-passe incorretos.': 'Incorrect email address or password.',
  'Entra na tua conta para continuar.': 'Sign in to continue.',
  'Escreve ELIMINAR para confirmar.': 'Type DELETE to confirm.',
  'A conta em sessão mudou. Volta a abrir a confirmação.': 'The signed-in account changed. Reopen the confirmation.',
  'Confirma o tipo e as datas do registo.': 'Check the entry type and dates.',
  'Introduz entre 1 minuto e 24 horas extra num único dia.': 'Enter between 1 minute and 24 hours of overtime for one day.',
  'Intervalo inválido.': 'Invalid date range.',
  'Registo indisponível.': 'Entry unavailable.',
  'Pedido indisponível.': 'Request unavailable.',
  'Pedido Google inválido.': 'Invalid Google sign-in request.',
  'Formato inválido.': 'Invalid format.',
  'O pedido é demasiado grande.': 'The request is too large.',
  'Pedido inválido.': 'Invalid request.',
  'A autenticação está temporariamente indisponível.': 'Authentication is temporarily unavailable.',
  'Serviço temporariamente indisponível. Tenta novamente.': 'The service is temporarily unavailable. Please try again.',
};

export const t = (text) => isEnglish && Object.hasOwn(english, text) ? english[text] : text;
export const apiError = (text, status) => isEnglish && !Object.hasOwn(english, text)
  ? t(status === 503 ? 'Serviço temporariamente indisponível. Tenta novamente.' : 'Ocorreu um erro. Tenta novamente.')
  : t(text);

const staticPortuguese = new Map(Object.entries(staticEnglish).map(([pt, en]) => [en.trim(), pt]));
const runtimePortuguese = new Map(Object.entries(english).map(([pt, en]) => [en, pt]));
const languageLink = document.querySelector('.language-switch');

// Guardamos referências ao texto original antes de a app preencher os dados da conta.
const bindings = [];
const initialCatalog = isEnglish ? staticPortuguese : new Map(Object.keys(staticEnglish).map(pt => [pt, pt]));
const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
while (walker.nextNode()) {
  const node = walker.currentNode;
  const original = node.data;
  const message = original.trim();
  const pt = initialCatalog.get(message);
  if (!pt || node.parentElement.closest('script, style')) continue;
  const translatedPrefix = isEnglish ? staticEnglish[pt].match(/^\s*/)[0].length : 0;
  const leading = original.match(/^\s*/)[0].slice(translatedPrefix);
  const trailing = original.match(/\s*$/)[0];
  bindings.push(() => { node.data = leading + (isEnglish ? staticEnglish[pt] : pt) + trailing; });
}
for (const element of document.querySelectorAll('[aria-label], [alt], meta[content]')) {
  for (const attr of ['aria-label', 'alt', 'content']) {
    const pt = initialCatalog.get(element.getAttribute(attr));
    if (pt) bindings.push(() => element.setAttribute(attr, isEnglish ? staticEnglish[pt] : pt));
  }
}

export function translateDisplayedMessage(message) {
  return t(runtimePortuguese.get(message) ?? message);
}

languageLink?.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  isEnglish = !isEnglish;
  locale = isEnglish ? 'en-GB' : 'pt-PT';
  document.documentElement.lang = locale;
  const language = isEnglish ? 'en' : 'pt';
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = 'ritmora_lang=' + language + '; Path=/; Max-Age=31536000; SameSite=Lax' + secure;

  const url = new URL(location.href);
  url.searchParams.set('lang', language);
  history.replaceState(history.state, '', url);
  url.searchParams.set('lang', isEnglish ? 'pt' : 'en');
  languageLink.href = url.href;
  languageLink.lang = isEnglish ? 'pt' : 'en';
  languageLink.textContent = languageLink.lang.toUpperCase();
  languageLink.title = isEnglish ? 'Português' : 'English';
  languageLink.setAttribute('aria-label', languageLink.title);

  for (const update of bindings) update();
  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest) manifest.href = '/manifest.webmanifest' + (isEnglish ? '?lang=en' : '');
  document.dispatchEvent(new Event('ritmora:languagechange'));
});
