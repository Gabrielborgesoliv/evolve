// Perfil, amigos e mensagens. Tudo passa pelas funções do banco (atualizacao-5.sql).
import * as D from './dados.js';

export const social = { me: null, people: [], avatars: {}, messages: [], with: null, error: '' };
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
export const friendly = e => /my_social|save_profile|request_friend|schema cache|PGRST202/i.test(e.message || '')
  ? 'Falta atualizar o banco: rode o arquivo atualizacao-5.sql no Supabase.' : D.friendly(e);
export function reset() { Object.assign(social, { me: null, people: [], avatars: {}, messages: [], with: null, error: '' }); for (const k in versions) delete versions[k]; }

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
export const send = (to, body) => rpc('send_message', { p_to: to, p_body: body });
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
