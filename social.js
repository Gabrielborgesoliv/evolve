// Perfil, amigos e mensagens. Tudo passa pelas funções do banco (atualizacao-5.sql).
import * as D from './dados.js';

export const social = { me: null, people: [], avatars: {}, messages: [], with: null, error: '',
  media: {}, pending: [], stickers: [], panel: false, removing: false, editing: null };
const versions = {};

// Contas por nome de usuário: o Supabase exige um e-mail, então o app monta um endereço que não recebe nada.
// Este domínio precisa ser o mesmo do atualizacao-6.sql.
export const DOMAIN = '@gabrielborgesoliv.github.io';
export const RESERVED = ['admin', 'evolua', 'evolve', 'suporte', 'support', 'root', 'system', 'sistema', 'moderador'];
export const cleanName = text => text.trim().replace(/^@/, '').toLowerCase();
export const validName = text => /^[a-z0-9_.]{3,20}$/.test(cleanName(text));
export const isAlias = email => (email || '').endsWith(DOMAIN);
// Contas antigas, criadas com e-mail, continuam entrando digitando o e-mail no mesmo campo.
export const isEmail = text => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text.trim());
export const loginEmail = text => isEmail(text) ? text.trim() : cleanName(text) + DOMAIN;
const rpc = (name, args) => D.q(D.sb.rpc(name, args));
const safe = src => /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(src || '') ? src : null;
export const avatarOf = id => safe(social.avatars[id]);
export const unread = () => social.people.reduce((n, p) => n + (p.unread || 0), 0);
export const friendly = e => /send_media|my_stickers|get_media|edit_message|delete_message|create_sticker/i.test(e.message || '') && /schema cache|find the function|does not exist/i.test(e.message)
  ? 'Falta atualizar o banco: rode o arquivo atualizacao-7.sql no Supabase.'
  : /my_social|save_profile|request_friend|schema cache|PGRST202/i.test(e.message || '')
  ? 'Falta atualizar o banco: rode o arquivo atualizacao-5.sql no Supabase.' : D.friendly(e);
export function reset() { Object.assign(social, { me: null, people: [], avatars: {}, messages: [], with: null, error: '', media: {}, pending: [], stickers: [], panel: false, removing: false, editing: null });
  if (channel) D.sb.removeChannel?.(channel); channel = null; queue = Promise.resolve(); for (const k in versions) delete versions[k]; }

// Devolve true se algo mudou. As fotos só são baixadas quando trocam.
export async function refresh() {
  const before = JSON.stringify([social.me, social.people, social.error]);
  try {
    const data = await rpc('my_social');
    const changed = [data.me, ...data.people].filter(p => versions[p.id] !== p.v);
    if (changed.length) {
      const got = await rpc('avatars', { p_ids: changed.map(p => p.id) });
      for (const p of changed) { versions[p.id] = p.v; social.avatars[p.id] = got[p.id]; }
    }
    social.me = data.me; social.people = data.people; social.error = '';
    return changed.length > 0 || before !== JSON.stringify([social.me, social.people, social.error]);
  } catch (e) {
    social.error = friendly(e);
    return before !== JSON.stringify([social.me, social.people, social.error]);
  }
}
export async function loadMessages(id) {
  const rows = await rpc('conversation', { p_with: id });
  if (social.with !== id) return false;
  const changed = JSON.stringify(rows) !== JSON.stringify(social.messages);
  social.messages = rows;
  return changed;
}
export const request = username => rpc('request_friend', { p_username: username });
export const act = (other, action) => rpc('friend_action', { p_other: other, p_action: action });
export const saveProfile = async changes => { await rpc('save_profile', changes); await refresh(); };

// Corta um quadrado no meio e reduz para 256 px antes de enviar.
export async function shrink(file) {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode().catch(() => { throw new Error('Não consegui abrir essa imagem.'); });
    const side = Math.min(img.naturalWidth, img.naturalHeight), canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

// ===== Imagens, figurinhas, edição e envio =====
const safeMedia = src => /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/]+=*$/.test(src || '') ? src : null;
export const mediaOf = id => safeMedia(social.media[id]);
// Baixa só as imagens que ainda não estão no aparelho.
export async function loadMedia(ids) {
  const missing = [...new Set(ids)].filter(id => id && !social.media[id]);
  for (let i = 0; i < missing.length; i += 4) Object.assign(social.media, await rpc('get_media', { p_ids: missing.slice(i, i + 4) }));
  return missing.length > 0;
}
export async function loadStickers() { social.stickers = await rpc('my_stickers'); await loadMedia(social.stickers); }
export async function createSticker(data) { social.media[await rpc('create_sticker', { p_data: data })] = data; await loadStickers(); }
export const saveSticker = async id => { await rpc('save_sticker', { p_media: id }); await loadStickers(); };
export const deleteSticker = async id => { await rpc('delete_sticker', { p_media: id }); await loadStickers(); };
export const editMessage = (id, body) => rpc('edit_message', { p_id: id, p_body: body });
export const deleteMessage = id => rpc('delete_message', { p_id: id });

// A mensagem aparece na hora e é enviada em fila, para chegar na ordem em que foi escrita.
let queue = Promise.resolve(), serial = 0;
export function post(to, item, onchange) {
  const p = { key: ++serial, to, kind: 'text', body: '', ...item };
  social.pending.push(p); onchange();
  push(p, onchange);
}
function push(p, onchange) {
  p.failed = '';
  queue = queue.then(async () => {
    if (!social.pending.includes(p)) return;
    try {
      if (p.kind === 'text') await rpc('send_message', { p_to: p.to, p_body: p.body });
      else {
        const id = await rpc('send_media', { p_to: p.to, p_kind: p.kind, p_data: p.data || null, p_media: p.media || null });
        if (p.data) social.media[id] = p.data;
      }
    } catch (e) { p.failed = friendly(e); onchange(); return; }
    try { if (social.with === p.to) await loadMessages(p.to); } catch { /* a próxima busca traz */ }
    social.pending = social.pending.filter(x => x !== p); onchange();
  });
}
export function retry(key, onchange) { const p = social.pending.find(x => x.key === key); if (p) { push(p, onchange); onchange(); } }
export const discard = key => social.pending = social.pending.filter(x => x.key !== key);

// Aviso instantâneo de mensagem nova. Se falhar, a busca de tempos em tempos continua valendo.
let channel = null;
export function listen(onping) {
  if (channel || !social.me || !D.sb.channel) return;
  channel = D.sb.channel('u:' + social.me.id).on('broadcast', { event: 'ping' }, onping).subscribe();
}

const load = async file => {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  const url = URL.createObjectURL(file), img = new Image();
  try { img.src = url; await img.decode().catch(() => { throw new Error('Não consegui abrir essa imagem.'); }); return img; }
  finally { URL.revokeObjectURL(url); }
};
// Foto para a conversa: no máximo 1280 px e leve o bastante para o banco.
export async function photo(file) {
  const img = await load(file), canvas = document.createElement('canvas');
  for (const [side, quality] of [[1280, .78], [1280, .62], [960, .6], [720, .55], [480, .5]]) {
    const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k)); canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 500000) return data;
  }
  throw new Error('Essa imagem é pesada demais.');
}
// Figurinha: a imagem inteira num quadrado transparente, com cantos redondos e um texto opcional.
export async function sticker(file, text) {
  const img = await load(file), size = 320, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d'), k = (size - 16) / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k, x = (size - w) / 2, y = (size - h) / 2;
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 28); g.clip(); g.drawImage(img, x, y, w, h); g.restore();
  const label = (text || '').trim().toUpperCase();
  if (label) {
    let font = 46; do g.font = `900 ${font}px system-ui, sans-serif`; while (g.measureText(label).width > size - 24 && (font -= 2) > 16);
    g.textAlign = 'center'; g.textBaseline = 'bottom'; g.lineJoin = 'round'; g.lineWidth = font / 5;
    g.strokeStyle = '#111'; g.strokeText(label, size / 2, size - 12, size - 24); g.fillStyle = '#fff'; g.fillText(label, size / 2, size - 12, size - 24);
  }
  return canvas.toDataURL('image/webp', .85);
}
