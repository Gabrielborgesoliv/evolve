// Saudação e tela de boas-vindas.
import { S, today } from './estado.js';
import { esc, fmt, cap, LOGO_PATH } from './telas.js';

export function greeting() {
  if (S.data.prefs.greeting === 'eai') return 'E aí';
  const h = new Date().getHours();
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
export function welcome() {
  const name = S.data.prefs.name;
  return `<div class="welcome"><svg class="welcome-logo" viewBox="142 426 982 450" aria-label="Evolua" role="img"><path d="${LOGO_PATH}"/></svg>
    <div class="welcome-text"><p>${cap(fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
    <h1>${greeting()}${name ? `,<br>${esc(name)}` : ''}${S.data.prefs.greeting === 'eai' ? '?' : ''}</h1></div>
    <button class="welcome-go" data-a="begin">Começar</button></div>`;
}
