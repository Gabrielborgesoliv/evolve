// Estado compartilhado entre telas e ações.
import * as L from './logica.js';
export const today = () => L.iso(new Date());
export const S = { user: null, data: null, page: 'home', date: today(), form: null, error: '', notice: '', recovering: false, email: '' };
