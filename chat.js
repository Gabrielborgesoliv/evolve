// Tela Chat: amigos, pedidos e conversa.
import { S } from './estado.js';
import { icon } from './icones.js';
import { social, avatarOf, mediaOf } from './social.js';
import { esc, empty, avatar } from './telas.js';

const label = p => p.name || '@' + p.username;
const face = (p, cls = '') => avatar(avatarOf(p.id), label(p).replace('@', ''), cls);
// Sem nome cadastrado o título já é o @, então ele não se repete embaixo.
const handle = p => p.name ? '@' + esc(p.username) : '';
const who = (p, detail) => `${face(p)}<span class="set-text"><b>${esc(label(p))}</b>${detail ? `<small>${detail}</small>` : ''}</span>`;
const time = s => { const d = new Date(s), same = d.toDateString() === new Date().toDateString();
  return d.toLocaleString('pt-BR', same ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
// Foguinho: aceso quando os dois já falaram hoje, apagado quando ainda falta.
const fire = p => p.fire?.n ? `<span class="fire ${p.fire.today ? '' : 'waiting'}" title="${p.fire.today ? 'Foguinho em dia' : 'Conversem hoje para não apagar'}">${icon('flame')}${p.fire.n}</span>` : '';
const section = (title, rows) => rows ? `<h3>${title}</h3><section class="set-group">${rows}</section>` : '';

export function friendsList() {
  const of = s => social.people.filter(p => p.status === s);
  const incoming = of('incoming').map(p => `<div class="set-row static" data-friend="${p.id}">${who(p, `${handle(p)} quer ser seu amigo`.trim())}
    <button class="icon-btn accept" data-a="friend" data-v="accept" aria-label="Aceitar @${esc(p.username)}">${icon('ok')}</button>
    <button class="icon-btn" data-a="friend" data-v="remove" aria-label="Recusar @${esc(p.username)}">${icon('x')}</button></div>`).join('');
  const friends = of('friend').map(p => `<button class="set-row" data-a="talk" data-v="${p.id}">${who(p, p.last ? `${p.mine ? 'Você: ' : ''}${esc(p.last.slice(0, 80))}` : handle(p))}
    ${fire(p)}${p.unread ? `<span class="count">${p.unread > 99 ? '99+' : p.unread}</span>` : icon('right')}</button>`).join('');
  const outgoing = of('outgoing').map(p => `<div class="set-row static" data-friend="${p.id}">${who(p, p.name ? `${handle(p)}, aguardando resposta` : 'Aguardando resposta')}<button class="btn text" data-a="friend" data-v="remove">Cancelar</button></div>`).join('');
  const blocked = of('blocked').map(p => `<div class="set-row static" data-friend="${p.id}">${who(p, 'Bloqueado')}<button class="btn text" data-a="friend" data-v="unblock">Desbloquear</button></div>`).join('');
  return section('Pedidos', incoming) + (friends ? section('Amigos', friends)
    : empty('chat', 'Nenhum amigo ainda', 'Adicione alguém pelo @ ou passe o seu para um amigo.')) + section('Enviados', outgoing) + section('Bloqueados', blocked);
}

const picture = (id, data, cls, alt) => { const src = data || mediaOf(id); return src ? `<img class="${cls}" src="${src}" alt="${alt}">` : `<span class="${cls} ghost">${alt}</span>`; };
function content(m) {
  if (m.deleted) return '<p class="gone">Mensagem apagada</p>';
  if (m.kind === 'image') return picture(m.media, m.data, 'shot', 'Foto');
  if (m.kind === 'sticker') return picture(m.media, m.data, 'sticker', 'Figurinha');
  return `<p>${esc(m.body)}</p>`;
}
const bubble = (m, mine, foot, attrs) => `<button type="button" class="msg ${mine ? 'mine' : ''} ${m.deleted ? '' : m.kind || ''}" ${attrs}>${content(m)}<time>${foot}</time></button>`;

export function messagesHtml() {
  const sent = social.messages.map(m => bubble(m, m.mine, `${m.edited && !m.deleted ? 'editada · ' : ''}${time(m.at)}`, `data-a="msg" data-v="${m.id}"`));
  const waiting = social.pending.filter(p => p.to === social.with).map(p => bubble(p, true,
    p.failed ? `${icon('alert')}Não enviada. Toque para ver.` : `${icon('clock')}Enviando`, `data-a="unsent" data-v="${p.key}" data-state="${p.failed ? 'failed' : 'sending'}"`));
  return sent.concat(waiting).join('') || '<p class="muted hello">Nenhuma mensagem ainda. Diga um oi.</p>';
}

// Faixa acima da caixa: edição em andamento ou figurinhas.
export function extraHtml() {
  if (social.editing) return `<div class="editing">${icon('edit')}<span>Editando mensagem</span><button type="button" class="btn text" data-a="canceledit">Cancelar</button></div>`;
  if (!social.panel) return '';
  const items = social.stickers.map(id => `<button type="button" data-a="usesticker" data-v="${id}" aria-label="${social.removing ? 'Apagar figurinha' : 'Enviar figurinha'}">${picture(id, null, 'sticker', 'Figurinha')}${social.removing ? icon('x') : ''}</button>`).join('');
  return `<div class="stickers ${social.removing ? 'removing' : ''}"><div class="stickers-head"><label class="btn soft">${icon('plus')}Criar figurinha<input type="file" accept="image/*" data-c="sticker" class="sr"></label>
    ${social.stickers.length ? `<button type="button" class="btn text" data-a="delstickers">${social.removing ? 'Pronto' : 'Apagar'}</button>` : ''}</div>
    <div class="sticker-grid">${items || '<p class="muted">Crie a primeira a partir de uma foto.</p>'}</div></div>`;
}

export function chat() {
  const p = social.people.find(x => x.id === social.with && x.status === 'friend');
  if (p) return `<header class="talk-head" data-friend="${p.id}"><button class="icon-btn" data-a="leave" aria-label="Voltar para as conversas">${icon('left')}</button>${who(p, handle(p))}<span id="talk-fire">${fire(p)}</span>
      <details class="menu"><summary class="icon-btn" aria-label="Opções da conversa">${icon('more')}</summary><div>
        <button data-a="friend" data-v="remove">${icon('x')}Remover amigo</button><button data-a="friend" data-v="block" class="danger">${icon('alert')}Bloquear</button></div></details></header>
    <div id="msgs" aria-live="polite">${messagesHtml()}</div>
    <div class="composer"><div id="extra">${extraHtml()}</div><form data-f="message" novalidate>
      <label class="icon-btn" title="Enviar foto">${icon('image')}<input type="file" accept="image/*" data-c="chatimg" class="sr" aria-label="Enviar foto"></label>
      <button type="button" class="icon-btn" data-a="stickers" aria-label="Figurinhas">${icon('sticker')}</button>
      <textarea name="body" rows="1" maxlength="2000" placeholder="Mensagem" aria-label="Mensagem"></textarea><button class="pri" aria-label="Enviar">${icon('send')}</button></form></div>`;
  const head = '<header class="head"><h2>Chat</h2></header>';
  if (social.error) return `${head}${empty('alert', 'Chat indisponível', esc(social.error), '<button class="btn soft" data-a="reload">Tentar de novo</button>')}`;
  if (!social.me) return `${head}<div class="skeleton"></div><div class="skeleton"></div>`;
  return `${head}<form data-f="friend" class="group add" novalidate><label class="field"><span class="label">Adicionar amigo</span><input name="username" maxlength="21" placeholder="@ da pessoa" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button class="pri wide">${icon('plus')}Enviar pedido</button></form>
    <p class="muted mine-at">Seu @ é <b>@${esc(social.me.username)}</b><button class="btn text" data-a="copyme">${icon('copy')}Copiar</button></p>
    <div id="people">${friendsList()}</div>`;
}

export const fireHtml = () => { const p = social.people.find(x => x.id === social.with); return p ? fire(p) : ''; };
