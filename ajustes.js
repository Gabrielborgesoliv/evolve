// Ajustes: uma tela com categorias e uma subtela para cada uma, como nas configurações do celular.
import { S } from './estado.js';
import { icon } from './icones.js';
import { state as reminders } from './lembretes.js';
import { esc, remindersBlock, installBlock, myAvatar } from './telas.js';
import { social, avatarOf, isAlias } from './social.js';

export const VERSION = '12';
const TITLES = { profile: 'Perfil e conta', look: 'Aparência', start: 'Início e boas-vindas', goals: 'Objetivos', reminders: 'Lembretes', app: 'Aplicativo', about: 'Sobre' };

const link = (id, ic, title, detail) => `<button class="set-row" data-a="sub" data-v="${id}"><span class="set-ic">${icon(ic)}</span><span class="set-text"><b>${title}</b><small ${id === 'reminders' ? 'id="remind-sub"' : ''}>${detail}</small></span>${icon('right')}</button>`;
const group = (title, rows) => `<h3>${title}</h3><section class="set-group">${rows}</section>`;
const toggle = (name, title, detail, on) => `<label class="switch"><span><b>${title}</b><small>${detail}</small></span><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
const choice = (name, title, options, value) => `<div class="set-choice"><span class="label">${title}</span><div class="seg" role="radiogroup" aria-label="${title}">${options.map(([v, n]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}>${n}</label>`).join('')}</div></div>`;
// Tudo que está dentro deste formulário salva sozinho.
const form = html => `<form data-f="prefs" class="group" novalidate>${html}<p id="prefs-status" class="muted" role="status">Salvo automaticamente.</p></form>`;

export const remindDetail = () => !reminders.supported ? 'Não disponível neste navegador' : reminders.on ? `Ligados às ${reminders.time}` : 'Desligados';
// Foto e @ ficam fora do formulário de preferências: são salvos no perfil.
function identity() {
  const me = social.me;
  if (social.error) return `<p class="note">${icon('alert')}${esc(social.error)}</p>`;
  if (!me) return '<div class="skeleton"></div>';
  return `<section class="group photo">${myAvatar('big')}<div><label class="btn soft">${icon('edit')}${avatarOf(me.id) ? 'Trocar foto' : 'Escolher foto'}<input type="file" accept="image/*" data-c="photo" class="sr"></label>
      ${avatarOf(me.id) ? '<button class="btn text danger" data-a="nophoto">Remover foto</button>' : ''}</div></section>
    <h3>Nome de usuário</h3><form data-f="username" class="group" novalidate><label class="field"><span class="label">Seu @, único no Evolua</span><input name="username" maxlength="21" value="${esc(me.username)}" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
      <p class="muted">${isAlias(S.user.email) ? 'É com ele que você entra, e é' : 'É'} por ele que seus amigos te adicionam. De 3 a 20 letras sem acento, números, ponto ou _.</p><button class="pri wide set-gap">Salvar @</button></form>`;
}

const PAGES = {
  profile: p => `${identity()}${form(`<label class="field"><span class="label">Como podemos te chamar?</span><input name="name" maxlength="40" value="${esc(p.name)}" autocomplete="nickname" placeholder="Seu nome"></label>`)}
    ${group('Conta', `${isAlias(S.user.email) ? '' : `<div class="set-row static"><span class="set-ic">${icon('user')}</span><span class="set-text"><b>E-mail</b><small>${esc(S.user.email)}</small></span></div>`}
      <details class="more"><summary><span class="set-ic">${icon('key')}</span>Trocar senha</summary><form data-f="newpass" novalidate><label class="field"><span class="label">Nova senha</span><input name="password" type="password" minlength="8" required autocomplete="new-password" placeholder="Pelo menos 8 caracteres"></label><button class="pri wide">Salvar nova senha</button></form></details>`)}
    <button class="btn wide set-gap" data-a="logout">${icon('logout')}Sair da conta</button>
    <button class="btn text danger wide set-gap" data-a="delaccount">Excluir minha conta</button>`,
  look: p => form(`${choice('theme', 'Tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']], p.theme || 'auto')}
    ${choice('textSize', 'Tamanho do texto', [['normal', 'Normal'], ['large', 'Grande']], p.textSize || 'normal')}
    ${toggle('motion', 'Animações', 'Movimentos ao trocar de tela e concluir', p.motion !== false)}`),
  start: p => form(`${toggle('welcome', 'Tela de boas-vindas', 'Aparece ao abrir o app de novo', p.welcome !== false)}
    ${choice('greeting', 'Saudação', [['time', 'Pelo horário'], ['eai', 'E aí!']], p.greeting || 'time')}
    <label class="field"><span class="label">Abrir o app em</span><select name="startPage">${[['home', 'Início'], ['daily', 'Diários'], ['weekly', 'Semana'], ['progress', 'Progresso']].map(([v, n]) => `<option value="${v}" ${v === (p.startPage || 'home') ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    ${toggle('showStreak', 'Mostrar sequência no Início', 'O cartão com os últimos 7 dias', p.showStreak !== false)}
    ${toggle('showWeek', 'Mostrar a semana no Início', 'Os objetivos semanais abaixo dos de hoje', p.showWeek !== false)}`),
  goals: p => form(`${toggle('hideDone', 'Esconder objetivos concluídos', 'Ficam fora das listas, mas continuam contando', p.hideDone)}
    ${toggle('editPast', 'Permitir marcar o passado', 'Marcar dias e semanas que já passaram', p.editPast)}
    ${toggle('vibrate', 'Vibrar ao concluir', 'Um toque curto no celular', p.vibrate)}`),
  reminders: () => `<section class="group" id="app-lembretes">${remindersBlock()}</section>`,
  app: () => `<section class="group" id="app-install">${installBlock()}</section>
    ${group('Atualização', `<div class="group"><p class="muted">Se algo parecer desatualizado, recarregue para buscar a versão mais nova.</p><button class="btn wide set-gap" data-a="update">${icon('repeat')}Recarregar e atualizar</button></div>`)}`,
  about: () => `<section class="group about"><p><b>Evolua</b></p><p class="muted">Versão ${VERSION}</p><p class="muted">Objetivos diários e semanais, um dia de cada vez.</p><p class="muted">Seus dados ficam na sua conta e aparecem em qualquer aparelho em que você entrar.</p></section>`,
};

export function settings() {
  const p = S.data.prefs;
  if (PAGES[S.sub]) return `<header class="head sub"><button class="icon-btn" data-a="back" aria-label="Voltar aos ajustes">${icon('left')}</button><h2>${TITLES[S.sub]}</h2></header>${PAGES[S.sub](p)}`;
  const theme = { auto: 'Tema automático', light: 'Tema claro', dark: 'Tema escuro' }[p.theme || 'auto'];
  return `<header class="head"><h2>Ajustes</h2></header>
    <button class="profile" data-a="sub" data-v="profile">${myAvatar()}<span class="set-text"><b>${esc(p.name || 'Adicionar seu nome')}</b><small>${social.me ? '@' + esc(social.me.username) : isAlias(S.user.email) ? '' : esc(S.user.email)}</small></span>${icon('right')}</button>
    ${group('Personalização', link('look', 'settings', 'Aparência', `${theme}, texto e animações`) + link('start', 'home', 'Início e boas-vindas', 'Saudação e o que aparece') + link('goals', 'target', 'Objetivos', 'Como as listas funcionam'))}
    ${group('Aplicativo', link('reminders', 'bell', 'Lembretes', remindDetail()) + link('app', 'phone', 'Aplicativo', 'Instalar e atualizar') + link('about', 'spark', 'Sobre', `Evolua, versão ${VERSION}`))}
    <button class="btn wide set-gap" data-a="logout">${icon('logout')}Sair da conta</button>`;
}
