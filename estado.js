// Estado compartilhado entre telas e ações.
import * as L from './logica.js';
export const today = () => L.iso(new Date());
export const S = { user: null, data: null, page: 'home', date: today(), month: null, tab: 'summary', sub: null, welcome: false, range: '30', compare: 'week', form: null, error: '', notice: '', recovering: false, email: '' };
