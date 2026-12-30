// Tela Chat: amigos, pedidos e conversa.
import { S } from './estado.js';
import { icon } from './icones.js';
import { social, avatarOf } from './social.js';
import { esc, empty, avatar } from './telas.js';

const label = p => p.name || '@' + p.username;
const face = (p, cls = '') => avatar(avatarOf(p.id), label(p).replace('@', ''), cls);
// Sem nome cadastrado o título já é o @, então ele não se repete embaixo.
const handle = p => p.name ? '@' + esc(p.username) : '';
const who = (p, detail) => `${face(p)}<span class="set-text"><b>${esc(label(p))}</b>${detail ? `<small>${detail}</small>` : ''}</span>`;
const time = s => { const d = new Date(s), same = d.toDateString() === new Date().toDateString();
  return d.toLocaleString('pt-BR', same ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
const section = (title, rows) => rows ? `<h3>${title}</h3><section class="set-group">${rows}</section>` : '';

export function friendsList() {
  const of = s => social.people.filter(p => p.status === s);
  const incoming = of('incoming').map(p => `<div class="set-row static" data-friend="${p.id}">${who(p, `${handle(p)} quer ser seu amigo`.trim())}
    <button class="icon-btn accept" data-a="friend" data-v="accept" aria-label="Aceitar @${esc(p.username)}">${icon('ok')}</button>
    <button class="icon-btn" data-a="friend" data-v="remove" aria-label="Recusar @${esc(p.username)}">${icon('x')}</button></div>`).join('');
  const friends = of('friend').map(p => `<button class="set-row" data-a="talk" data-v="${p.id}">${who(p, p.last ? `${p.mine ? 'Você: ' : ''}${esc(p.last.slice(0, 80))}` : handle(p))}
    ${p.unread ? `<span class="count">${p.unread > 99 ? '99+' : p.unread}</span>` : icon('right')}</button>`).join('');
  const outgoing = of('outgoing').map(p => `<div class="set-row static" data-friend="${p.id}">${who(p, p.name ? `${handle(p)}, aguardando resposta` : 'Aguardando resposta')}<button class="btn text" data-a="friend" data-v="remove">Cancelar</button></div>`).join('');
  const blocked = of('blocked').map(p => `<div class="set-row static" data-friend="${p.id}">${who(p, 'Bloqueado')}<button class="btn text" data-a="friend" data-v="unblock">Desbloquear</button></div>`).join('');
  return section('Pedidos', incoming) + (friends ? section('Amigos', friends)
    : empty('chat', 'Nenhum amigo ainda', 'Adicione alguém pelo @ ou passe o seu para um amigo.')) + section('Enviados', outgoing) + section('Bloqueados', blocked);
}

export function messagesHtml() {
  return social.messages.map(m => `<div class="msg ${m.mine ? 'mine' : ''}"><p>${esc(m.body)}</p><time>${time(m.at)}</time></div>`).join('')
    || '<p class="muted hello">Nenhuma mensagem ainda. Diga um oi.</p>';
}

export function chat() {
  const p = social.people.find(x => x.id === social.with && x.status === 'friend');
  if (p) return `<header class="talk-head" data-friend="${p.id}"><button class="icon-btn" data-a="leave" aria-label="Voltar para as conversas">${icon('left')}</button>${who(p, handle(p))}
      <details class="menu"><summary class="icon-btn" aria-label="Opções da conversa">${icon('more')}</summary><div>
        <button data-a="friend" data-v="remove">${icon('x')}Remover amigo</button><button data-a="friend" data-v="block" class="danger">${icon('alert')}Bloquear</button></div></details></header>
    <div id="msgs" aria-live="polite">${messagesHtml()}</div>
    <form data-f="message" class="composer" novalidate><textarea name="body" rows="1" maxlength="2000" placeholder="Mensagem" aria-label="Mensagem"></textarea><button class="pri" aria-label="Enviar">${icon('send')}</button></form>`;
  const head = '<header class="head"><h2>Chat</h2></header>';
  if (social.error) return `${head}${empty('alert', 'Chat indisponível', esc(social.error), '<button class="btn soft" data-a="reload">Tentar de novo</button>')}`;
  if (!social.me) return `${head}<div class="skeleton"></div><div class="skeleton"></div>`;
  return `${head}<form data-f="friend" class="group add" novalidate><label class="field"><span class="label">Adicionar amigo</span><input name="username" maxlength="21" placeholder="@ da pessoa" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button class="pri wide">${icon('plus')}Enviar pedido</button></form>
    <p class="muted mine-at">Seu @ é <b>@${esc(social.me.username)}</b><button class="btn text" data-a="copyme">${icon('copy')}Copiar</button></p>
    <div id="people">${friendsList()}</div>`;
}
