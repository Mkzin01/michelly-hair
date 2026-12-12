/* Michelly Hair — Painel da cabeleireira
   Os dados ficam na conta da Michelly no Supabase (só ela os pode ler, por regras de acesso
   na base de dados) e com uma cópia neste dispositivo para funcionar sem rede.
   O PIN protege o painel quando o telemóvel fica pousado. */
'use strict';

const LS_KEY = 'mh_salao_v1';
const SS_KEY = 'mh_unlocked';
const LOCK_AFTER_MS = 5 * 60 * 1000;

// Tempos de manutenção (dias) e frases para as mensagens
const CATS = {
  coloracao:  { l: 'Coloração',        d: 35, desde: 'a tua coloração',     da: 'da tua coloração' },
  madeixas:   { l: 'Madeixas',         d: 56, desde: 'as tuas madeixas',    da: 'das tuas madeixas' },
  balayage:   { l: 'Balayage',         d: 56, desde: 'o teu balayage',      da: 'do teu balayage' },
  alisamento: { l: 'Alisamento',       d: 84, desde: 'o teu alisamento',    da: 'do teu alisamento' },
  tratamento: { l: 'Tratamento',       d: 28, desde: 'o teu tratamento',    da: 'do teu tratamento' },
  corte:      { l: 'Corte / Brushing', d: 42, desde: 'o teu corte',         da: 'do teu corte' },
  outro:      { l: 'Outro serviço',    d: 42, desde: 'a tua última visita', da: 'da tua próxima visita' },
};

const DEFAULTS = {
  salon: 'Michelly Hair', owner: 'Michelly', phone: '', instagram: '', review: '', baseUrl: '',
  goal: 3000, minValue: 50, need: 5, vipAt: 10,
  bdayGift: 'um tratamento a metade do preço',
  lostOffer: '10% de desconto no próximo serviço',
  pinHash: '',
};

// Prémio do cartão completo: a cliente escolhe uma destas opções
const REWARDS = [
  { l: 'Hidratação profunda Truss', cat: 'tratamento' },
  { l: 'Escova grátis', cat: 'corte' },
  { l: 'Desconto de 15% (serviços de 100 € ou mais)', cat: 'outro' },
];
const REWARD_TXT = 'hidratação profunda Truss, escova grátis ou 15% de desconto num serviço de 100 € ou mais';

const MONTHS = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MONTHS_S = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const WEEKDAYS = ['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];

/* ---------- utilitários ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const daysBetween = (a, b) => Math.round((b - a) / 864e5);
const fmtD = s => { const d = parseD(s); return `${d.getDate()} ${MONTHS_S[d.getMonth()]}`; };
const fmtDY = s => { const d = parseD(s); return `${d.getDate()} ${MONTHS_S[d.getMonth()]} ${d.getFullYear()}`; };
const fmtLong = s => { const d = parseD(s); return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
const eur = n => (Math.round(n * 100) / 100).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;
const falta = (n, s, p) => `${n === 1 ? 'Falta' : 'Faltam'} ${plural(n, s, p)}`;
const first = c => nameCase(c.name).split(' ')[0];
const initials = c => c.name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- dados ---------- */
var NEEDS_SAVE = false; // dados mudados por uma atualização das regras: guardar na conta
let DB = loadDB();
function loadDB() {
  let d; try { d = JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { /* vazio */ }
  d = d || {};
  d.settings = Object.assign({}, DEFAULTS, d.settings || {});
  d.clients = d.clients || [];
  d.vouchers = d.vouchers || [];
  if ((d.settings.rulesV || 0) < 3) { if ([25, 30].includes(Number(d.settings.minValue))) d.settings.minValue = 50; d.settings.rulesV = 3; NEEDS_SAVE = true; }
  d.clients.forEach(c => { c.visits = (c.visits || []).sort((x, y) => x.date.localeCompare(y.date) || (x.t || 0) - (y.t || 0)); });
  return d;
}
const rkey = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(7))].map(x => a[x % a.length]).join(''); };
function save() {
  DB.clients.forEach(c => { if (!c.key) c.key = rkey(); settle(c); c.name = nameCase(c.name); });
  try { localStorage.setItem(LS_KEY, JSON.stringify(DB)); }
  catch (e) { alert('Não foi possível guardar. O armazenamento do telemóvel pode estar cheio.'); }
  markDirty();
}

/* ---------- nuvem (Supabase): login e sincronização ---------- */
const SB_URL = SB.url, SB_KEY = SB.key; // em salao.js; chave pública: os dados estão protegidos pelas regras RLS
const AUTH_KEY = 'mh_auth', SYNC_KEY = 'mh_sync', EMAIL_KEY = 'mh_email';
const readJ = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
function hasData(d) { return !!(d.clients.length || d.vouchers.length || d.settings.pinHash); }
const freshSync = () => ({ rev: null, dirty: false, mod: null, at: null, uid: null });
let AUTH = readJ(AUTH_KEY);
let SYNC = readJ(SYNC_KEY) || Object.assign(freshSync(), hasData(DB) ? { dirty: true, mod: new Date().toISOString() } : {});
let syncErr = '';
const saveSync = () => localStorage.setItem(SYNC_KEY, JSON.stringify(SYNC));
const jwt = t => { try { return JSON.parse(decodeURIComponent(escape(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return {}; } };
function setAuth(x) {
  if (!x) { AUTH = null; localStorage.removeItem(AUTH_KEY); return; }
  const p = jwt(x.access_token);
  AUTH = { access_token: x.access_token, refresh_token: x.refresh_token, expires_at: Number(x.expires_at) || p.exp || Math.floor(Date.now() / 1000) + 3600, id: p.sub, email: p.email || (AUTH && AUTH.email) || '' };
  localStorage.setItem(AUTH_KEY, JSON.stringify(AUTH));
}
class AuthGone extends Error {}
let refreshing = null;
async function token(force) {
  if (!AUTH) throw new AuthGone();
  if (!force && AUTH.expires_at * 1000 - 60000 > Date.now()) return AUTH.access_token;
  if (!refreshing) refreshing = (async () => {
    try { setAuth(await sb('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: AUTH.refresh_token }, auth: false })); }
    catch (e) { if (e.status >= 400 && e.status < 500) { setAuth(null); throw new AuthGone(); } throw e; }
    finally { refreshing = null; }
  })();
  await refreshing;
  return AUTH.access_token;
}
async function sb(path, { method = 'GET', body, auth = true, prefer, retry = true } = {}) {
  const h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (auth) h.Authorization = 'Bearer ' + await token();
  if (prefer) h.Prefer = prefer;
  const r = await fetch(SB_URL + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
  if (r.status === 401 && auth && retry) { await token(true); return sb(path, { method, body, auth, prefer, retry: false }); }
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* não é JSON */ }
  if (!r.ok) {
    const e = new Error((j && (j.msg || j.message || j.error_description || j.error)) || 'Erro ' + r.status);
    e.status = r.status; e.code = j && (j.error_code || j.code); throw e;
  }
  return j;
}
const rowUrl = () => '/rest/v1/salao?user_id=eq.' + AUTH.id;
async function cloudGet() { const rows = await sb(rowUrl() + '&select=data,updated_at'); return (rows && rows[0]) || null; }
function adopt(row) {
  localStorage.setItem(LS_KEY, JSON.stringify(row.data)); DB = loadDB();
  Object.assign(SYNC, { rev: row.updated_at, dirty: false, mod: null, at: new Date().toISOString() }); saveSync();
}
let pushT = 0, pushing = false;
function markDirty() {
  SYNC.dirty = true; SYNC.mod = new Date().toISOString(); saveSync();
  clearTimeout(pushT); pushT = setTimeout(push, 900); syncBadge();
}
async function push() {
  clearTimeout(pushT);
  if (!AUTH || !SYNC.dirty) return;
  if (pushing) { pushT = setTimeout(push, 900); return; }
  pushing = true; const mod = SYNC.mod; let conflict = false;
  try {
    const body = { data: DB, updated_at: new Date().toISOString() };
    const rows = SYNC.rev
      ? await sb(rowUrl() + '&updated_at=eq.' + encodeURIComponent(SYNC.rev), { method: 'PATCH', body, prefer: 'return=representation' })
      : await sb('/rest/v1/salao?on_conflict=user_id', { method: 'POST', body: Object.assign(body, { user_id: AUTH.id }), prefer: 'resolution=merge-duplicates,return=representation' });
    if (!rows || !rows.length) conflict = true; // a conta mudou noutro dispositivo entretanto
    else {
      Object.assign(SYNC, { rev: rows[0].updated_at, at: new Date().toISOString(), dirty: SYNC.mod !== mod }); saveSync(); syncErr = '';
      if (SYNC.dirty) pushT = setTimeout(push, 900);
    }
  } catch (e) { syncFail(e); }
  pushing = false;
  if (conflict) await refreshFromCloud();
  syncBadge();
}
function syncFail(e) {
  if (e instanceof AuthGone) { if (!$('#loginf')) renderLogin('A sessão terminou. Entra outra vez: as alterações deste telemóvel não se perdem.'); return; }
  syncErr = e instanceof TypeError ? '' : (e.message || 'erro');
  syncBadge();
}
/* junta este dispositivo com a conta; devolve true se os dados locais foram substituídos pelos da conta */
async function reconcile() {
  if (!AUTH) return false;
  let row; try { row = await cloudGet(); } catch (e) { syncFail(e); return false; }
  if (!row) { if (hasData(DB)) { SYNC.dirty = true; SYNC.rev = null; saveSync(); await push(); } return false; }
  if (row.updated_at === SYNC.rev) { if (SYNC.dirty) await push(); return false; }
  if (!SYNC.dirty || !hasData(DB)) { adopt(row); return true; }
  if (!SYNC.rev) { // primeira vez neste dispositivo e há dados dos dois lados
    const n = ((row.data && row.data.clients) || []).length;
    if (confirm(`A tua conta já tem ${plural(n, 'cliente', 'clientes')} e este dispositivo tem ${plural(DB.clients.length, 'cliente', 'clientes')}.\n\nOK: usar as da conta (as deste dispositivo ficam guardadas num ficheiro de cópia).\nCancelar: substituir a conta pelas deste dispositivo.`)) {
      download(`michelly-hair-copia-dispositivo-${iso(today())}.json`, { app: 'mh-fidelizacao', v: 1, data: DB });
      adopt(row); return true;
    }
  } else if (new Date(row.updated_at) > new Date(SYNC.mod)) {
    adopt(row); toast('Atualizado com as alterações feitas noutro dispositivo.'); return true;
  }
  SYNC.rev = row.updated_at; saveSync(); await push(); return false;
}
async function refreshFromCloud() {
  if (await reconcile() && $('#view')) { closeSheet(true); if (UI.client && !byId(UI.client)) UI.client = null; renderApp(); }
}
function syncTxt() {
  if (!AUTH) return '';
  if (SYNC.dirty) {
    if (!navigator.onLine) return 'Sem rede: as alterações ficam neste dispositivo e vão para a conta quando houver rede.';
    return syncErr ? `Ainda não foi possível guardar na conta (${syncErr}). Os dados estão seguros neste dispositivo.` : 'A guardar na conta…';
  }
  if (SYNC.at) { const d = new Date(SYNC.at); return `✓ Tudo guardado na conta · ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  return '✓ Tudo guardado na conta.';
}
function syncBadge() { const el = $('#syncst'); if (el) { el.textContent = syncTxt(); el.classList.toggle('mut', !SYNC.dirty); } }
addEventListener('online', () => push());
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const S = () => DB.settings;
const byId = id => DB.clients.find(c => c.id === id);

/* ---------- regras da cliente ---------- */
const paid = c => c.visits.filter(v => !v.reward);
const lastPaid = c => { const p = paid(c); return p[p.length - 1]; };
const isVip = c => paid(c).length >= S().vipAt;
const canMsg = c => !!(c.consent && c.consent.msgs);
const hasFuture = c => !!(c.next && c.next.date >= iso(today()));
const sortVisits = c => c.visits.sort((a, b) => a.date.localeCompare(b.date) || (a.t || 0) - (b.t || 0));

function rhythm(c) {
  const p = paid(c); const lv = p[p.length - 1];
  if (!lv) return null;
  if (p.length >= 3) {
    const r = p.slice(-6); let sum = 0;
    for (let i = 1; i < r.length; i++) sum += daysBetween(parseD(r[i - 1].date), parseD(r[i].date));
    const avg = Math.round(sum / (r.length - 1));
    if (avg >= 10) return { d: Math.min(avg, 150), real: true };
  }
  return { d: (CATS[lv.cat] || CATS.outro).d, real: false };
}
function status(c) {
  const lv = lastPaid(c);
  if (!lv) return { isNew: true };
  const r = rhythm(c);
  const since = daysBetween(parseD(lv.date), today());
  const due = addDays(parseD(lv.date), r.d);
  return { lv, r, since, due, toDue: daysBetween(today(), due), lost: since > 90, appt: hasFuture(c) };
}
function contactedSince(c, days) {
  return c.contacted && daysBetween(parseD(c.contacted), today()) < days;
}
const weeksTxt = days => { const w = Math.max(1, Math.round(days / 7)); return plural(w, 'semana', 'semanas'); };
const missing = c => Math.max(0, S().need - c.stamps);
// Ao completar o cartão, o prémio fica guardado à espera (c.prize) e o cartão recomeça logo;
// os carimbos a mais passam para o cartão novo.
function settle(c) {
  const n = S().need; let got = 0;
  if (n > 0) while (c.stamps >= n) { c.stamps -= n; c.prize = (c.prize || 0) + 1; got++; }
  return got;
}
const prizeTxt = p => p === 1 ? 'um prémio' : `${p} prémios`;
function missingTxt(c, panel) {
  const n = missing(c), p = c.prize || 0;
  if (panel) return p ? `Tem ${prizeTxt(p)} à espera. ${falta(n, 'visita', 'visitas')} para o próximo.` : `${falta(n, 'visita', 'visitas')} para o prémio.`;
  return p ? `Tens ${prizeTxt(p)} à tua espera! Escolhe: ${REWARD_TXT}.` : `${falta(n, 'visita', 'visitas')} para o teu prémio à escolha: ${REWARD_TXT}.`;
}
function genCode(name) {
  const base = (name.normalize('NFD').replace(/[^\p{L}]/gu, '').toUpperCase() || 'MH').slice(0, 4);
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do { code = base + '-' + Array.from({ length: 3 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); }
  while (DB.clients.some(c => c.code === code));
  return code;
}

/* ---------- WhatsApp ---------- */
function phoneIntl(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 9) d = '351' + d;
  return d;
}
const noEmoji = t => String(t).replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/[ \t]{2,}/g, ' ').replace(/ ([!?.,])/g, '$1');
const waUrl = (phone, text) => `https://wa.me/${phone ? phoneIntl(phone) : ''}?text=${encodeURIComponent(noEmoji(text))}`;
function openWa(phone, text) { window.open(waUrl(phone, text), '_blank', 'noopener'); }
const sig = () => `\n— ${S().salon.includes(S().owner) ? S().salon : `${S().owner}, ${S().salon}`}`;

/* ---------- links de cartão e vale ---------- */
function b64url(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function baseUrl() {
  let b = (S().baseUrl || '').trim();
  if (!b) b = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
  return b.endsWith('/') ? b : b + '/';
}
// Link curto: texto compacto separado por ~ e codificado em base64url.
// Só vai no link o que difere dos dados fixos em salao.js.
const D0 = new Date(2020, 0, 1);
const d36 = d => Math.round((parseD(d) - D0) / 864e5).toString(36);
const clean = t => String(t || '').replace(/[~|,^=]/g, ' ').replace(/\s+/g, ' ').trim();
const svcCode = (desc, cat) => desc ? clean(desc) : (CAT_CODE[cat] || 'o');
function b64text(t) {
  const bytes = new TextEncoder().encode(t);
  let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Link curto: o cartão é lido ao vivo da conta (função cartao no Supabase), por isso está sempre atualizado
function cardLink(c) {
  if (!c.key) { c.key = rkey(); save(); }
  return baseUrl() + 'c#' + c.key;
}
// Formato antigo (dados dentro do link), já não é usado nas mensagens
function cardLinkFull(c) {
  const s = S();
  const nx = hasFuture(c) ? [d36(c.next.date), (c.next.time || '').replace(':', ''), svcCode(c.next.desc, c.next.cat)].join(',') : '';
  const hist = c.visits.slice(-6).reverse().map(v => [d36(v.date), svcCode(v.desc && v.desc.replace(/\s*\(oferta do cartão\)/i, ''), v.cat)].concat(v.reward ? ['1'] : []).join(',')).join('|');
  const mine = { n: s.salon, o: s.owner, ph: phoneIntl(s.phone), ig: s.instagram.replace(/^@/, ''), rv: s.review || '', need: s.need, min: s.minValue, vip: s.vipAt };
  const ov = Object.keys(mine).filter(k => String(mine[k] ?? '') !== String(SALAO[k] ?? '')).map(k => k + '=' + clean(mine[k])).join('^');
  const parts = ['3', clean(c.name), c.stamps, paid(c).length, c.code, nx, hist, d36(iso(today())), ov];
  while (parts.length && parts[parts.length - 1] === '') parts.pop();
  return baseUrl() + 'c#' + b64text(parts.join('~'));
}
function voucherLink(v) {
  const s = S();
  return baseUrl() + 'c#v=' + b64url({ t: 'v', ...v, sl: { n: s.salon, o: s.owner, ph: phoneIntl(s.phone), ig: s.instagram.replace(/^@/, '') } });
}

/* ---------- mensagens ---------- */
// Primeira mensagem do cartão: ainda sem prémios e no máximo 1 carimbo/1 visita paga
const isFirstCard = c => !c.prize && !c.rewards && c.stamps <= 1 && paid(c).length <= 1;
const MSG = {
  welcome: c => `Olá ${first(c)}! Bem-vinda ao cartão de fidelização ${S().salon}.${c.stamps ? ' Já ganhaste o teu 1.º carimbo!' : ''}\n\nFunciona assim: cada visita de ${S().minValue} € ou mais vale 1 carimbo. Ao ${S().need}.º carimbo escolhes um prémio: ${REWARD_TXT}.\n\nVê aqui o teu cartão:\n${cardLink(c)}${sig()}`,
  card: c => isFirstCard(c) ? MSG.welcome(c) : `Olá ${first(c)}! O teu cartão ${S().salon}: ${c.prize ? `tens ${prizeTxt(c.prize)} à tua espera!${c.stamps ? ` E já tens ${c.stamps}/${S().need} carimbos para o próximo.` : ''}` : `${Math.min(c.stamps, S().need)}/${S().need} carimbos. ${falta(missing(c), 'visita', 'visitas')} para o teu prémio à escolha.`}\n\nVê aqui o teu cartão:\n${cardLink(c)}${sig()}`,
  recall: (c, st) => `Olá ${first(c)}! Já passaram ${weeksTxt(st.since)} desde ${(CATS[st.lv.cat] || CATS.outro).desde}. ${missingTxt(c)} Queres que te reserve um horário esta semana?${sig()}`,
  bday: c => `Feliz aniversário, ${first(c)}! Este mês é teu: tens ${S().bdayGift} até ao fim de ${MONTHS[today().getMonth()]}. Queres que te marque um horário para te mimares?${sig()}`,
  lost: (c, st) => `Olá ${first(c)}, tenho saudades tuas! Já não te vejo há ${plural(Math.max(3, Math.floor(st.since / 30)), 'mês', 'meses')}. Para voltares, guardei-te ${S().lostOffer}. Queres que te reserve um horário?${sig()}`,
  remind: c => `Olá ${first(c)}! Só para lembrar: amanhã, ${fmtLong(c.next.date)}${c.next.time ? `, às ${c.next.time}` : ''}, tens marcação no ${S().salon}${c.next.desc || c.next.cat ? ` (${c.next.desc || (CATS[c.next.cat] || CATS.outro).l})` : ''}. Se não puderes vir, avisa-me por favor para eu dar a vaga a outra cliente. Até amanhã!`,
  confirm: c => `Olá ${first(c)}! Ficou marcado: ${fmtLong(c.next.date)}${c.next.time ? ` às ${c.next.time}` : ''}${c.next.desc || c.next.cat ? ` — ${c.next.desc || (CATS[c.next.cat] || CATS.outro).l}` : ''}. Na véspera envio-te um lembrete. Até lá!${sig()}`,
  review: c => `Obrigada pela visita, ${first(c)}! Se gostaste do resultado, deixas-me uma avaliação no Google? Demora 30 segundos e ajuda imenso um salão pequeno como o meu:\n${S().review}`,
  vaga: (c, slot, st) => `Olá ${first(c)}! Tenho uma vaga ${slot} e lembrei-me logo de ti — já está quase na altura ${(CATS[st.lv.cat] || CATS.outro).da}. Queres ficar com ela? É para quem responder primeiro!${sig()}`,
  consent: name => `Olá ${name || ''}! Sou a ${S().owner}, do ${S().salon}. Para te dar o cartão de fidelização (${S().need} visitas = ${REWARD_TXT}), preciso da tua autorização para guardar o teu nome, telemóvel, data de aniversário e o histórico dos serviços, e para te enviar lembretes e ofertas por WhatsApp. Os dados ficam só comigo, não são partilhados com ninguém, e podes pedir para os ver ou apagar quando quiseres. Respondes "SIM" para aceitar?`,
  thanksRef: (ref, friend) => `Olá ${first(ref)}! Obrigada por me trazeres a ${first(friend)}! Ganhaste 1 carimbo extra no teu cartão!\n\n${cardLink(ref)}${sig()}`,
  vip: c => `${first(c)}, chegaste às ${S().vipAt} visitas! A partir de hoje és Cliente Dourada do ${S().salon}: tens prioridade na agenda e és a primeira a saber das vagas. Obrigada pela confiança!${sig()}`,
};

/* ---------- PIN ---------- */
async function hashPin(p) {
  const s = 'mh-salao::' + p;
  if (window.crypto && crypto.subtle) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381; for (const ch of s) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return 'f' + h.toString(16);
}

/* ---------- arranque ---------- */
const UI = { tab: 'hoje', client: null, q: '' };
const root = $('#root');
function boot() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has('access_token') || h.has('error_description')) history.replaceState(null, '', location.pathname + location.search);
  if (h.get('access_token') && /^(invite|recovery|signup|magiclink)$/.test(h.get('type') || '')) {
    setAuth({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_at: h.get('expires_at') });
    return renderSetPassword(h.get('type'));
  }
  if (h.get('error_description')) return renderLogin('O link do email já não é válido. Carrega em "Esqueci-me da palavra-passe" para receberes um novo.');
  if (!AUTH) return renderLogin();
  start();
}
async function start(fresh) {
  if (SYNC.uid && SYNC.uid !== AUTH.id) { localStorage.removeItem(LS_KEY); DB = loadDB(); SYNC = freshSync(); }
  SYNC.uid = AUTH.id; saveSync();
  if (fresh) sessionStorage.setItem(SS_KEY, '1');
  root.innerHTML = `<div class="lock">${logoFull(220)}<p class="caps mut" style="margin-top:14px">A carregar as clientes…</p></div>`;
  await Promise.race([reconcile(), new Promise(r => setTimeout(r, 8000))]);
  if (!AUTH) return renderLogin('A sessão terminou. Entra outra vez.');
  if (NEEDS_SAVE || DB.clients.some(c => !c.key || c.stamps >= S().need || c.name !== nameCase(c.name))) { NEEDS_SAVE = false; save(); }
  if (!S().pinHash) return renderSetup();
  if (sessionStorage.getItem(SS_KEY) === '1') return renderApp();
  renderLock();
}
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); push(); return; }
  if (!AUTH) return;
  if (hiddenAt && Date.now() - hiddenAt > LOCK_AFTER_MS && S().pinHash) { sessionStorage.removeItem(SS_KEY); closeSheet(); renderLock(); }
  if ($('#view') || $('#lockf')) refreshFromCloud();
});

const loginErr = e => e instanceof TypeError ? 'Sem ligação à internet. Tenta de novo.'
  : e.code === 'invalid_credentials' || e.status === 400 && /invalid/i.test(e.message) ? 'Email ou palavra-passe errados.'
  : e.code === 'email_not_confirmed' ? 'Ainda não confirmaste o email. Abre o email que recebeste do Supabase.'
  : e.status === 429 || e.code === 'over_email_send_rate_limit' ? 'Demasiados pedidos. Espera uns minutos e tenta de novo.'
  : e.code === 'weak_password' ? 'Palavra-passe demasiado fraca. Usa pelo menos 8 caracteres, com letras e números.'
  : e.code === 'same_password' ? 'A nova palavra-passe tem de ser diferente da anterior.'
  : 'Não foi possível: ' + e.message;
async function signIn(email, password) {
  setAuth(await sb('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password }, auth: false }));
  localStorage.setItem(EMAIL_KEY, email);
}

const logo = (size = 40) => `<img class="logo-img" src="mono.jpg" width="${size}" height="${size}" alt="MH">`;
const logoFull = (w = 240) => `<img class="logo-img" src="logo.jpg" width="${w}" height="${Math.round(w * .818)}" alt="Michelly Hair" style="margin:0 auto">`;
const P = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  stamp: P('<path d="M12 3.2a2.9 2.9 0 0 1 2.9 2.9c0 1-.5 1.8-1.2 2.4l.6 3.5H9.7l.6-3.5a2.9 2.9 0 0 1 1.7-5.3z"/><path d="M5.5 12h13a1.5 1.5 0 0 1 1.5 1.5V16H4v-2.5A1.5 1.5 0 0 1 5.5 12z"/><path d="M6 19.8h12"/>'),
  clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  lock: P('<rect x="5.5" y="10.5" width="13" height="9" rx="1.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  today: P('<rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M4 9.5h16M8.5 3.5v4M15.5 3.5v4"/><circle cx="12" cy="14.5" r="1.2"/>'),
  users: P('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.6c1.6.6 2.6 2.2 3 4.4"/>'),
  chart: P('<path d="M4 20h16"/><path d="M7 16.5v-4M12 16.5V7M17 16.5v-7"/>'),
  more: P('<path d="M4 7h16M4 12h16M4 17h10"/>'),
  phone: P('<path d="M6.5 4h3l1.5 4-2 1.2a10 10 0 0 0 5.8 5.8l1.2-2 4 1.5v3A1.5 1.5 0 0 1 18.5 19 14.5 14.5 0 0 1 5 5.5 1.5 1.5 0 0 1 6.5 4z"/>'),
  gift: P('<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3.5 9h17M12 9v11M12 9c-1.5-3.5-5-4-5-1.8C7 9 12 9 12 9zm0 0c1.5-3.5 5-4 5-1.8C17 9 12 9 12 9z"/>'),
  star: P('<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>'),
  back: P('<path d="M14.5 6l-6 6 6 6"/>'),
  search: P('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>'),
  wa: `<svg class="i wa-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>`,
  cake: P('<path d="M5 20h14M6 20v-7a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 18 13v7"/><path d="M6 15.5c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 1-.5 1.5-.5"/><path d="M12 11.5V9M12 6.5c.8-.7.8-1.6 0-2.5-.8.9-.8 1.8 0 2.5z"/>'),
  calendar: P('<rect x="4" y="5.5" width="16" height="14" rx="1.5"/><path d="M4 9.5h16M8.5 3.5v4M15.5 3.5v4"/>'),
};

function renderLogin(msg = '') {
  closeSheet(true);
  root.innerHTML = `
  <div class="lock">
    ${logoFull(240)}
    <p class="caps mut" style="margin-top:6px">Painel do salão</p>
    <form id="loginf" style="width:100%;text-align:left;margin-top:14px">
      <label class="f"><span>Email</span><input class="in" name="email" type="email" autocomplete="username" required value="${esc(localStorage.getItem(EMAIL_KEY) || '')}"></label>
      <label class="f"><span>Palavra-passe</span><input class="in" name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary block" style="margin-top:22px">Entrar</button>
      <button type="button" class="btn ghost block" id="forgot" style="margin-top:6px">Esqueci-me da palavra-passe</button>
      <p id="lockmsg" class="small mut center" style="margin-top:12px;min-height:20px">${esc(msg)}</p>
    </form>
    <p class="tiny mut" style="margin-top:10px">As clientes ficam guardadas na tua conta e aparecem em qualquer telemóvel ou computador onde entres.</p>
  </div>`;
  const f = $('#loginf'), m = $('#lockmsg'), b = $('button.primary', f);
  setTimeout(() => (f.email.value ? f.password : f.email).focus(), 50);
  f.onsubmit = async e => {
    e.preventDefault(); b.disabled = true; b.textContent = 'A entrar…'; m.textContent = '';
    try { await signIn(f.email.value.trim(), f.password.value); start(true); }
    catch (err) { m.textContent = loginErr(err); b.disabled = false; b.textContent = 'Entrar'; f.password.value = ''; }
  };
  $('#forgot').onclick = async () => {
    const email = f.email.value.trim();
    if (!f.email.checkValidity() || !email) { m.textContent = 'Escreve primeiro o teu email.'; return f.email.focus(); }
    try {
      await sb('/auth/v1/recover?redirect_to=' + encodeURIComponent(location.href.split('#')[0].split('?')[0]), { method: 'POST', body: { email }, auth: false });
      m.textContent = 'Enviámos um email com um link para escolheres uma nova palavra-passe. Vê também no spam.';
    } catch (err) { m.textContent = loginErr(err); }
  };
}

function renderSetPassword(type) {
  const rec = type === 'recovery';
  root.innerHTML = `
  <div class="lock" style="justify-content:flex-start;padding-top:48px">
    ${logoFull(220)}
    <div class="ornament" style="width:100%"><span class="caps">${rec ? 'Nova palavra-passe' : 'Bem-vinda'}</span></div>
    <p class="lead" style="margin:0 auto">${rec ? 'Escolhe uma nova palavra-passe para entrares no painel.' : 'Escolhe a palavra-passe que vais usar para entrar no painel, em qualquer telemóvel ou computador.'}</p>
    <form id="pwf" style="width:100%;text-align:left;margin-top:10px">
      <p class="small mut" style="margin-top:8px">Conta: <b>${esc(AUTH.email)}</b></p>
      <label class="f"><span>Palavra-passe (mínimo 8 caracteres)</span><input class="in" name="p1" type="password" minlength="8" required autocomplete="new-password"></label>
      <label class="f"><span>Repetir palavra-passe</span><input class="in" name="p2" type="password" minlength="8" required autocomplete="new-password"></label>
      <button class="btn primary block" style="margin-top:22px">Guardar e entrar</button>
      <p id="lockmsg" class="small mut center" style="margin-top:12px;min-height:20px"></p>
    </form>
  </div>`;
  const f = $('#pwf'), m = $('#lockmsg'), b = $('button.primary', f);
  f.onsubmit = async e => {
    e.preventDefault();
    if (f.p1.value !== f.p2.value) { m.textContent = 'As palavras-passe não coincidem.'; return; }
    b.disabled = true; m.textContent = '';
    try {
      await sb('/auth/v1/user', { method: 'PUT', body: { password: f.p1.value } });
      if (AUTH.email) localStorage.setItem(EMAIL_KEY, AUTH.email);
      start(true);
    } catch (err) {
      b.disabled = false;
      if (err instanceof AuthGone || err.status === 401 || err.status === 403) return renderLogin('O link do email expirou. Carrega em "Esqueci-me da palavra-passe" para receberes um novo.');
      m.textContent = loginErr(err);
    }
  };
}

function renderSetup() {
  root.innerHTML = `
  <div class="lock" style="justify-content:flex-start;padding-top:48px">
    ${logoFull(220)}
    <div class="ornament" style="width:100%"><span class="caps">Bem-vinda</span></div>
    <p class="lead" style="margin:0 auto">Vamos preparar o painel do salão. Demora um minuto.</p>
    <form id="setup" style="width:100%;text-align:left;margin-top:10px">
      <label class="f"><span>Nome do salão</span><input class="in" name="salon" value="${esc(S().salon)}" required></label>
      <label class="f"><span>O teu primeiro nome (aparece nas mensagens)</span><input class="in" name="owner" value="${esc(S().owner)}" required></label>
      <label class="f"><span>Telemóvel do salão (WhatsApp)</span><input class="in" name="phone" inputmode="tel" placeholder="912 345 678" required></label>
      <label class="f"><span>Instagram (opcional)</span><input class="in" name="instagram" placeholder="@michellyhair"></label>
      <div class="grid2">
        <label class="f"><span>PIN (4 a 6 números)</span><input class="in" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" required autocomplete="new-password"></label>
        <label class="f"><span>Repetir PIN</span><input class="in" name="pin2" type="password" inputmode="numeric" pattern="[0-9]{4,6}" required autocomplete="new-password"></label>
      </div>
      <p class="note">As clientes ficam guardadas <b>na tua conta</b> e só tu as vês. O PIN fecha o painel quando deixas o telemóvel pousado.</p>
      <button class="btn primary block" style="margin-top:26px">Começar</button>
    </form>
  </div>`;
  $('#setup').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.pin !== f.pin2) return toast('Os PIN não coincidem.');
    Object.assign(S(), { salon: f.salon.trim(), owner: f.owner.trim(), phone: f.phone.trim(), instagram: f.instagram.trim(), pinHash: await hashPin(f.pin) });
    save(); sessionStorage.setItem(SS_KEY, '1'); renderApp();
  };
}

let fails = 0, blockedUntil = 0;
function renderLock() {
  root.innerHTML = `
  <div class="lock">
    ${logoFull(260)}
    <p class="caps mut" style="margin-top:6px">Painel do salão</p>
    <form id="lockf" style="width:100%">
      <input class="in" id="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="PIN" aria-label="PIN" maxlength="6">
      <button class="btn primary block" style="margin-top:22px">Entrar</button>
      <p id="lockmsg" class="small mut" style="margin-top:12px;min-height:20px"></p>
    </form>
    <button type="button" class="btn ghost block" id="forgotpin">Esqueci-me do PIN</button>
  </div>`;
  const pin = $('#pin'); setTimeout(() => pin.focus(), 50);
  $('#forgotpin').onclick = () => {
    $('#forgotpin').remove();
    $('#lockf').outerHTML = `<form id="pwunlock" style="width:100%;text-align:left">
      <p class="small mut center" style="margin-top:18px">Entra com a palavra-passe da conta <b>${esc(AUTH.email)}</b> e depois escolhe um PIN novo.</p>
      <label class="f"><span>Palavra-passe</span><input class="in" name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary block" style="margin-top:18px">Entrar</button>
      <p id="lockmsg" class="small mut center" style="margin-top:12px;min-height:20px"></p></form>`;
    const f = $('#pwunlock'); f.password.focus();
    f.onsubmit = async e => {
      e.preventDefault();
      try { await signIn(AUTH.email, f.password.value); sessionStorage.setItem(SS_KEY, '1'); renderApp(); ACT.newPin(); }
      catch (err) { $('#lockmsg').textContent = loginErr(err); f.password.value = ''; }
    };
  };
  $('#lockf').onsubmit = async e => {
    e.preventDefault();
    if (Date.now() < blockedUntil) return ($('#lockmsg').textContent = 'Demasiadas tentativas. Espera 30 segundos.');
    if (await hashPin(pin.value) === S().pinHash) { fails = 0; sessionStorage.setItem(SS_KEY, '1'); renderApp(); }
    else {
      fails++; pin.value = '';
      if (fails >= 5) { blockedUntil = Date.now() + 30000; fails = 0; }
      $('#lockmsg').textContent = 'PIN errado.';
    }
  };
}

/* ---------- casca da app ---------- */
const TABS = [
  ['hoje', 'today', 'Hoje'], ['clientes', 'users', 'Clientes'], ['numeros', 'chart', 'Números'], ['mais', 'more', 'Mais'],
];
function renderApp() {
  root.innerHTML = `
  <div class="app">
    <header class="top"><div class="row">${logo(40)}<div class="brand grow">${esc(S().salon)}</div>
      <button class="icon-btn" id="lockbtn" aria-label="Bloquear">${ICON.lock}</button></div></header>
    <main id="view"></main>
  </div>
  <nav class="tabs"><img class="side-logo logo-img" src="logo.jpg" alt="Michelly Hair" width="150" height="123">
    <div class="in-tabs">${TABS.map(([k, i, l]) => `<button class="tab" data-tab="${k}">${ICON[i]}${l}</button>`).join('')}</div>
    <button class="tab side-lock" id="sidelock">${ICON.lock}Bloquear</button></nav>`;
  $('#lockbtn').onclick = $('#sidelock').onclick = () => { sessionStorage.removeItem(SS_KEY); renderLock(); };
  $$('.tab[data-tab]').forEach(b => b.onclick = () => { UI.tab = b.dataset.tab; UI.client = null; render(); scrollTo(0, 0); });
  render();
}
let lastView = '';
function render() {
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
  const v = $('#view'); if (!v) return;
  if (UI.client && byId(UI.client)) v.innerHTML = viewClient(byId(UI.client));
  else v.innerHTML = ({ hoje: viewToday, clientes: viewClients, numeros: viewNumbers, mais: viewMore })[UI.tab]();
  const key = UI.client || UI.tab;
  if (key !== lastView) { v.classList.remove('anim'); void v.offsetWidth; v.classList.add('anim'); lastView = key; countUp(v); }
  else v.classList.remove('anim');
  bindView(v);
}
function countUp(scope) {
  $$('[data-count]', scope).forEach(el => {
    const end = Number(el.dataset.count), fmt = el.dataset.fmt || '', t0 = performance.now(), dur = 900;
    const out = n => fmt === 'eur' ? eur(Math.round(n)) : fmt === 'pct' ? Math.round(n) + '%' : String(Math.round(n));
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = out(end * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#a8844b', '#d9bd86', '#1c1c1e', '#f2e6cf', '#c9a46a'];
  box.innerHTML = Array.from({ length: 70 }, () => `<i style="left:${Math.random() * 100}%;background:${colors[Math.floor(Math.random() * colors.length)]};--x:${(Math.random() - .5) * 200}px;--r:${(Math.random() * 900 + 300) | 0}deg;--d:${(Math.random() * 1.4 + 1.8).toFixed(2)}s;animation-delay:${(Math.random() * .4).toFixed(2)}s;width:${6 + Math.random() * 5}px;height:${9 + Math.random() * 8}px"></i>`).join('');
  document.body.append(box); setTimeout(() => box.remove(), 4000);
  if (navigator.vibrate) navigator.vibrate([18, 40, 18]);
}
addEventListener('scroll', () => { const t = $('.top'); if (t) t.classList.toggle('scrolled', scrollY > 6); }, { passive: true });

/* delegação de cliques: data-act="acao" data-id="..." */
function bindView(scope) {
  $$('.btn.wa', scope).forEach(b => { if (!b.querySelector('svg')) b.insertAdjacentHTML('afterbegin', ICON.wa); });
  $$('[data-act]', scope).forEach(el => {
    el.addEventListener('click', ev => { ev.stopPropagation(); ACT[el.dataset.act]?.(el.dataset.id, el); });
  });
  const q = $('#q', scope);
  if (q) q.oninput = () => { UI.q = q.value; $('#clist').innerHTML = clientList(); bindView($('#clist')); };
}

/* ---------- componentes ---------- */
const stampsHtml = (c, big = false) => {
  const n = S().need, on = Math.min(c.stamps, n);
  return `<div class="stamps${big ? ' big' : ''}">${Array.from({ length: n }, (_, i) => `<i class="stamp${i < on ? ' on' : ''}${i === n - 1 ? ' last' : ''}" style="--i:${i}">${big ? (i === n - 1 ? '✦' : i + 1) : ''}</i>`).join('')}</div>`;
};
const avatar = (c, size) => `<div class="avatar${isVip(c) ? ' vip' : ''}"${size ? ` style="width:${size}px;height:${size}px;font-size:${Math.round(size * .42)}px"` : ''}>${esc(initials(c))}</div>`;
function itemCard(c, sub, actions, extra = '') {
  return `<div class="card${isVip(c) ? ' goldline' : ''}">
    <div class="item" data-act="open" data-id="${c.id}" style="cursor:pointer">${avatar(c)}
      <div class="grow"><div class="row between"><div class="who ellipsis">${esc(c.name)}</div>${stampsHtml(c)}</div>
      <div class="sub">${sub}</div>${extra}</div></div>
    ${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}
const svcLabel = v => esc(v.desc || (CATS[v.cat] || CATS.outro).l);

/* ---------- HOJE ---------- */
function viewToday() {
  const t = today(), ti = iso(t), tm = iso(addDays(t, 1));
  const h = new Date().getHours();
  const hello = h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';

  const agenda = DB.clients.filter(c => c.next && c.next.date === ti).sort((a, b) => (a.next.time || '').localeCompare(b.next.time || ''));
  const remind = DB.clients.filter(c => c.next && c.next.date === tm && !c.next.reminded && canMsg(c));
  const recall = DB.clients.map(c => [c, status(c)]).filter(([c, st]) =>
    !st.isNew && !st.lost && !st.appt && canMsg(c) && st.toDue <= 3 &&
    !(c.snooze && c.snooze > ti) && !(c.contacted && c.contacted >= st.lv.date && contactedSince(c, 7))
  ).sort((a, b) => a[1].toDue - b[1].toDue);
  const yr = t.getFullYear();
  const bdays = DB.clients.filter(c => c.bday && Number(c.bday.split('-')[0]) === t.getMonth() + 1 && c.bdaySent !== yr && canMsg(c))
    .sort((a, b) => a.bday.localeCompare(b.bday));
  const lost = DB.clients.map(c => [c, status(c)]).filter(([c, st]) => st.lost && !st.appt && canMsg(c) && !contactedSince(c, 30))
    .sort((a, b) => a[1].since - b[1].since);

  const backupOld = DB.clients.length >= 3 && (!DB.lastBackup || daysBetween(parseD(DB.lastBackup), t) > 14);
  const totalTodo = remind.length + recall.length + bdays.length + lost.length;

  const ym = ti.slice(0, 7), goal = S().goal;
  const rev = DB.clients.reduce((a, c) => a + paid(c).filter(v => v.date.startsWith(ym)).reduce((x, v) => x + (v.value || 0), 0), 0);
  const pct = Math.min(1, rev / goal), CIRC = 2 * Math.PI * 42;
  const active = DB.clients.filter(c => { const st = status(c); return !st.isNew && st.since <= 90; }).length;
  const widget = (icon, label, n, color, target) =>
    `<button class="widget${n ? '' : ' zero'}" data-act="goto" data-id="${target}"><i style="--w:${color}">${ICON[icon]}</i><b data-count="${n}">${n}</b><span>${label}</span></button>`;
  const section = (id, title, n, body, sub = '') =>
    `<section id="${id}" class="sec"><h2>${title} <span class="count">${n}</span></h2>${sub}<div class="list">${body}</div></section>`;

  let html = `
  <div class="today-top">
    <section class="hero">
      <img class="hero-wm logo-dark" src="mono.jpg" alt="">
      <div class="hero-txt">
        <p class="hero-date">${fmtLong(ti)}</p>
        <h1 class="hero-h">${hello},<br><em>${esc(S().owner)}</em></h1>
        <p class="hero-sub">${totalTodo ? `${plural(totalTodo, 'mensagem', 'mensagens')} para enviar hoje` : 'Está tudo em dia por hoje'}</p>
      </div>
      <button class="ring" data-act="tab" data-id="numeros" aria-label="Meta do mês: ${Math.round(pct * 100)}%">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="ring-bg"/><circle cx="50" cy="50" r="42" class="ring-fg" style="--c:${CIRC.toFixed(1)};--off:${(CIRC * (1 - pct)).toFixed(1)}"/></svg>
        <span class="ring-in"><span class="ring-v"><span data-count="${Math.round(pct * 100)}">${Math.round(pct * 100)}</span><small>%</small></span><span class="ring-l">da meta</span></span>
      </button>
      <div class="hero-foot"><span><b data-count="${rev}" data-fmt="eur">${eur(rev)}</b> de ${eur(goal)} este mês</span><span>${plural(active, 'cliente ativa', 'clientes ativas')}</span></div>
    </section>
    <div class="side-col">
      <div class="actions-row">
        <button class="act primary" data-act="pickClose"><i>${ICON.stamp}</i><span>Carimbo</span></button>
        <button class="act" data-act="newClient"><i>${ICON.plus}</i><span>Nova cliente</span></button>
        <button class="act" data-act="vaga"><i>${ICON.clock}</i><span>Tenho vaga</span></button>
        <button class="act" data-act="newVoucher"><i>${ICON.gift}</i><span>Vale-oferta</span></button>
      </div>
      <div class="widgets">
        ${widget('calendar', 'Agenda de hoje', agenda.length, '#ff3b30', 'sec-agenda')}
        ${widget('wa', 'Chamar de volta', recall.length + remind.length, '#a8844b', 'sec-recall')}
        ${widget('cake', 'Aniversários', bdays.length, '#ff6b9a', 'sec-bday')}
        ${widget('users', 'Recuperar', lost.length, '#007aff', 'sec-lost')}
      </div>
    </div>
  </div>`;

  if (backupOld) html += `<div class="note">Já passaram mais de 2 semanas sem cópia de segurança. <a href="#" data-act="backup">Fazer agora</a></div>`;

  if (agenda.length) html += section('sec-agenda', 'Agenda de hoje', agenda.length, agenda.map(c =>
    itemCard(c, `${c.next.time ? `<b>${esc(c.next.time)}</b> · ` : ''}${esc(c.next.desc || (CATS[c.next.cat] || CATS.outro).l)}`,
      `<button class="btn primary sm" data-act="close" data-id="${c.id}">${ICON.stamp}Fechar conta</button>`)).join(''));

  if (remind.length || recall.length) {
    const rem = remind.map(c => itemCard(c, `Marcação amanhã${c.next.time ? ` às <b>${esc(c.next.time)}</b>` : ''} · ${esc(c.next.desc || (CATS[c.next.cat] || CATS.outro).l)}`,
      `<button class="btn wa sm" data-act="remind" data-id="${c.id}">Enviar lembrete</button>`, `<div class="tags"><span class="tag green">Lembrete de véspera</span></div>`));
    const rec = recall.map(([c, st]) => {
      const late = st.toDue < 0 ? `<span class="tag red">${plural(-st.toDue, 'dia', 'dias')} depois da data</span>` : st.toDue === 0 ? `<span class="tag gold">É hoje</span>` : `<span class="tag gold">${falta(st.toDue, 'dia', 'dias')}</span>`;
      return itemCard(c,
        `${weeksTxt(st.since)} desde ${svcLabel(st.lv).toLowerCase()} · ${st.r.real ? `ritmo dela: ${weeksTxt(st.r.d)}` : `manutenção: ${weeksTxt(st.r.d)}`}`,
        `<button class="btn wa sm" data-act="recall" data-id="${c.id}">Chamar</button>
         <button class="btn sm" data-act="appt" data-id="${c.id}">Já marcou</button>
         <button class="btn ghost sm" data-act="snooze" data-id="${c.id}">Adiar</button>`,
        `<div class="tags">${late}${isVip(c) ? '<span class="tag gold">Dourada</span>' : ''}</div>`);
    });
    html += section('sec-recall', 'Chamar de volta', remind.length + recall.length, rem.concat(rec).join(''));
  }

  if (bdays.length) html += section('sec-bday', 'Aniversários este mês', bdays.length, bdays.map(c => {
    const [m, d] = c.bday.split('-').map(Number);
    return itemCard(c, `Faz anos a <b>${d} de ${MONTHS[m - 1]}</b> · mimo: ${esc(S().bdayGift)}`,
      `<button class="btn wa sm" data-act="bday" data-id="${c.id}">Dar os parabéns</button>`);
  }).join(''));

  if (lost.length) html += section('sec-lost', 'Recuperar clientes', lost.length, lost.map(([c, st]) =>
    itemCard(c, `Última visita a ${fmtDY(st.lv.date)} · há ${plural(Math.floor(st.since / 30), 'mês', 'meses')}`,
      `<button class="btn wa sm" data-act="lost" data-id="${c.id}">Tenho saudades tuas</button>`)).join(''),
    `<p class="small mut" style="margin:-6px 2px 12px">Não voltam há mais de 3 meses.</p>`);

  if (!DB.clients.length) {
    html += `<div class="allclear"><div class="ok">${ICON.plus}</div><h3>Começa pela primeira cliente</h3>
      <p>Adiciona-a ao fechar a conta: ela recebe o cartão no WhatsApp e já sai com o 1.º carimbo.</p>
      <button class="btn primary" style="margin-top:16px" data-act="newClient">${ICON.plus}Nova cliente</button></div>`;
  } else if (!totalTodo && !agenda.length) {
    html += `<div class="allclear"><div class="ok"><svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h3>Está tudo em dia</h3>
      <p>Quando chegar a altura da manutenção de uma cliente, ela aparece aqui para a chamares com um toque.</p></div>`;
  }
  return html;
}

/* ---------- CLIENTES ---------- */
function clientList() {
  const q = UI.q.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
  const list = DB.clients.filter(c => !q || (c.name + ' ' + c.phone + ' ' + c.code).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt'));
  if (!list.length) return `<div class="empty">${DB.clients.length ? 'Nenhuma cliente encontrada.' : 'Ainda não há clientes.'}</div>`;
  return list.map(c => {
    const st = status(c);
    let sub = st.isNew ? 'Sem visitas registadas' : `Última: ${fmtD(st.lv.date)} · ${svcLabel(st.lv)}`;
    let tags = '';
    if (isVip(c)) tags += '<span class="tag gold">Dourada</span>';
    if (st.appt) tags += `<span class="tag green">Marcada ${fmtD(c.next.date)}</span>`;
    else if (st.lost) tags += '<span class="tag red">+3 meses</span>';
    else if (!st.isNew && st.toDue <= 3) tags += '<span class="tag gold">Chamar</span>';
    if (c.prize) tags += `<span class="tag gold">${c.prize > 1 ? c.prize + ' prémios' : 'Prémio'} à espera</span>`;
    if (!canMsg(c)) tags += '<span class="tag">Sem mensagens</span>';
    return itemCard(c, sub, '', tags ? `<div class="tags">${tags}</div>` : '');
  }).join('');
}
function viewClients() {
  return `<div class="row between"><h1>Clientes</h1><button class="btn primary sm" data-act="newClient">${ICON.plus}Nova</button></div>
    <p class="lead">${plural(DB.clients.length, 'cliente', 'clientes')} · ${DB.clients.filter(isVip).length} douradas</p>
    <div class="search" style="margin:22px 0 18px">${ICON.search}<input class="in" id="q" placeholder="Procurar por nome, telemóvel ou código" value="${esc(UI.q)}" autocomplete="off"></div>
    <div id="clist" class="list">${clientList()}</div>`;
}

/* ---------- FICHA DA CLIENTE ---------- */
function viewClient(c) {
  const st = status(c), s = S(), p = paid(c);
  const total = p.reduce((a, v) => a + (v.value || 0), 0);
  const toVip = s.vipAt - p.length;
  const referrer = c.refBy && DB.clients.find(x => x.code === c.refBy);
  const pr = c.profile || {};
  return `
  <button class="back" data-act="back">${ICON.back}Voltar</button>
  <div class="row" style="margin-top:14px;gap:16px">${avatar(c, 62)}
    <div class="grow"><h1 style="font-size:32px">${esc(c.name)}</h1>
    <div class="tags">
      <a class="tag" href="tel:${esc(c.phone)}">${esc(c.phone)}</a>
      ${isVip(c) ? '<span class="tag gold">Cliente Dourada · prioridade</span>' : `<span class="tag">${falta(toVip, 'visita', 'visitas')} para Dourada</span>`}
    </div></div></div>

  <div class="card feature" style="margin-top:22px">
    <div class="row between"><span class="caps champ">Cartão</span><span class="small mut">${Math.min(c.stamps, s.need)}/${s.need} carimbos</span></div>
    ${stampsHtml(c, true)}
    ${c.prize ? `<button class="btn primary block" data-act="reward" data-id="${c.id}">${ICON.gift}Oferecer prémio${c.prize > 1 ? ` (${c.prize} à espera)` : ''}</button>` : ''}<p class="center serif mut" style="font-style:italic;font-size:17px${c.prize ? ';margin-top:10px' : ''}">${missingTxt(c, true)}</p>
    <div class="grid2" style="margin-top:12px">
      <button class="btn primary" data-act="close" data-id="${c.id}">${ICON.stamp}Carimbo</button>
      <button class="btn wa" data-act="sendCard" data-id="${c.id}">Enviar cartão</button>
    </div>
    <div class="grid2" style="margin-top:8px">
      <button class="btn" data-act="appt" data-id="${c.id}">${st.appt ? 'Ver marcação' : 'Marcar visita'}</button>
      <button class="btn" data-act="review" data-id="${c.id}">Pedir avaliação</button>
    </div>
  </div>

  ${st.appt ? `<div class="card" style="margin-top:10px"><span class="caps champ">Próxima marcação</span>
    <p class="serif" style="margin-top:8px;font-size:22px">${fmtLong(c.next.date)}${c.next.time ? ` · ${esc(c.next.time)}` : ''}</p>
    <p class="small mut">${esc(c.next.desc || (CATS[c.next.cat] || CATS.outro).l)}</p></div>` : ''}

  <h2>Resumo</h2>
  <div class="card"><dl class="kv">
    <dt>Visitas</dt><dd>${p.length} · gastou ${eur(total)}</dd>
    ${!st.isNew ? `<dt>Ritmo</dt><dd>${st.r.real ? `a cada ${weeksTxt(st.r.d)} (ritmo real)` : `${weeksTxt(st.r.d)} (padrão do serviço)`}</dd>
    <dt>Voltar até</dt><dd>${fmtDY(iso(st.due))} ${st.toDue < 0 ? `<span class="tag red">atrasada</span>` : ''}</dd>` : ''}
    <dt>Aniversário</dt><dd>${c.bday ? (() => { const [m, d] = c.bday.split('-').map(Number); return `${d} de ${MONTHS[m - 1]}`; })() : '—'}</dd>
    <dt>Prémios</dt><dd>${c.rewards || 0} oferecido(s)</dd>
    <dt>Código</dt><dd><b class="gold">${esc(c.code)}</b> · trouxe ${plural(c.refs || 0, 'amiga', 'amigas')}</dd>
    ${referrer ? `<dt>Veio por</dt><dd>${esc(referrer.name)}</dd>` : ''}
  </dl></div>

  <h2>Ficha técnica <span class="tag">Privado</span></h2>
  <form class="card" id="profile">
    <label class="f" style="margin-top:0"><span>Tipo de cabelo</span><input class="in" name="hair" value="${esc(pr.hair)}" placeholder="Ex.: ondulado, fino, poroso"></label>
    <label class="f"><span>Fórmula da cor</span><textarea class="in" name="formula" placeholder="Ex.: 6.0 + 7.1 (1:1) · oxidante 20 vol · 35 min">${esc(pr.formula)}</textarea></label>
    <label class="f"><span>Alergias / sensibilidades</span><input class="in" name="allergy" value="${esc(pr.allergy)}" placeholder="Ex.: PPD, couro cabeludo sensível"></label>
    <label class="f"><span>Preferências</span><textarea class="in" name="prefs" placeholder="Ex.: gosta de café sem açúcar, prefere sábados de manhã">${esc(pr.prefs)}</textarea></label>
    <button class="btn outline block" style="margin-top:14px">Guardar ficha</button>
  </form>

  <h2>Histórico</h2>
  <div class="card">${c.visits.length ? `<ul class="list-plain">${c.visits.slice().reverse().map(v => `
    <li><div class="grow"><div>${svcLabel(v)}${v.stamp ? ' <span class="champ">✦</span>' : ''}</div><div class="small mut">${fmtDY(v.date)}${v.note ? ` · ${esc(v.note)}` : ''}${v.bonus ? ' · carimbo de indicação' : ''}</div></div>
    <div class="row" style="gap:6px"><span>${v.bonus ? '+1 ✦' : v.reward ? 'Oferta' : eur(v.value || 0)}</span><button class="btn ghost sm" style="min-height:30px;padding:2px 8px" data-act="delVisit" data-id="${c.id}|${v.id}" aria-label="Apagar">✕</button></div></li>`).join('')}</ul>`
    : '<p class="mut small">Ainda sem visitas.</p>'}</div>

  <h2>Dados e RGPD</h2>
  <div class="card">
    <p class="small">Consentimento para guardar dados: <b>${c.consent?.data ? 'sim' : 'não'}</b>${c.consent?.date ? ` · ${fmtDY(c.consent.date)}` : ''}${c.consent?.how ? ` · ${esc(c.consent.how)}` : ''}</p>
    <label class="check"><input type="checkbox" id="msgsok" ${canMsg(c) ? 'checked' : ''}> Aceita receber mensagens por WhatsApp (lembretes e ofertas)</label>
    <div class="actions">
      <button class="btn sm" data-act="edit" data-id="${c.id}">Editar dados</button>
      <button class="btn sm" data-act="exportOne" data-id="${c.id}">Exportar dados</button>
      <button class="btn danger sm" data-act="delClient" data-id="${c.id}">Apagar cliente</button>
    </div>
  </div>`;
}

/* ---------- NÚMEROS ---------- */
function viewNumbers() {
  const s = S(), t = today(), ym = iso(t).slice(0, 7);
  const allPaid = DB.clients.flatMap(c => paid(c).map(v => ({ ...v, c })));
  const month = allPaid.filter(v => v.date.startsWith(ym));
  const rev = month.reduce((a, v) => a + (v.value || 0), 0);
  const day = t.getDate(), dim = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  const proj = day > 0 ? rev / day * dim : 0;
  const pct = Math.min(100, rev / s.goal * 100);
  const withVisits = DB.clients.filter(c => paid(c).length);
  const active = withVisits.filter(c => status(c).since <= 90).length;
  const returning = withVisits.filter(c => paid(c).length >= 2).length;
  // taxa de retorno: das clientes cuja 1.ª visita foi há mais de 60 dias, quantas voltaram
  const eligible = withVisits.filter(c => daysBetween(parseD(paid(c)[0].date), t) > 60);
  const rr = eligible.length ? Math.round(eligible.filter(c => paid(c).length >= 2).length / eligible.length * 100) : (withVisits.length ? Math.round(returning / withVisits.length * 100) : 0);
  const avg = allPaid.length ? allPaid.reduce((a, v) => a + (v.value || 0), 0) / allPaid.length : 0;
  const newM = DB.clients.filter(c => paid(c)[0]?.date.startsWith(ym)).length;
  const missingRev = Math.max(0, s.goal - rev);
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(t.getFullYear(), t.getMonth() - 5 + i, 1); return iso(d).slice(0, 7); });
  const mrev = months.map(m => allPaid.filter(v => v.date.startsWith(m)).reduce((a, v) => a + (v.value || 0), 0));
  const mx = Math.max(s.goal, ...mrev, 1);
  const rewardsM = DB.clients.reduce((a, c) => a + c.visits.filter(v => v.reward && v.date.startsWith(ym)).length, 0);

  return `<h1>Números</h1><p class="lead">${MONTHS[t.getMonth()][0].toUpperCase() + MONTHS[t.getMonth()].slice(1)} ${t.getFullYear()}</p>
  <div class="card feature" style="margin-top:22px">
    <div class="row between"><span class="caps champ">Meta do mês</span><span class="small mut">${eur(s.goal)}</span></div>
    <div style="font-family:var(--round);font-weight:700;font-size:46px;line-height:1.05;margin-top:8px;letter-spacing:-.03em" data-count="${rev}" data-fmt="eur">${eur(rev)}</div>
    <div class="bar"><i style="width:${pct}%;--p:${pct}%"></i></div>
    <p class="small mut" style="margin-top:8px">${Math.round(pct)}% da meta${missingRev > 0 ? ` · faltam ${eur(missingRev)}${avg ? ` (≈ ${Math.ceil(missingRev / avg)} visitas)` : ''}` : ' · meta atingida!'}</p>
    <p class="small" style="margin-top:4px">Ao ritmo atual fechas o mês em <b class="champ" style="font-weight:600">${eur(Math.round(proj))}</b>.</p>
  </div>
  <div class="kpis" style="margin-top:22px">
    <div class="kpi"><div class="l">Clientes ativas</div><div class="v" data-count="${active}">${active}</div><div class="h">vieram nos últimos 3 meses</div></div>
    <div class="kpi"><div class="l">Taxa de retorno</div><div class="v" data-count="${rr}" data-fmt="pct">${rr}%</div><div class="h">voltaram depois da 1.ª visita</div></div>
    <div class="kpi"><div class="l">Visitas este mês</div><div class="v" data-count="${month.length}">${month.length}</div><div class="h">${newM} cliente(s) nova(s)</div></div>
    <div class="kpi"><div class="l">Valor médio</div><div class="v" data-count="${Math.round(avg)}" data-fmt="eur">${eur(Math.round(avg))}</div><div class="h">por visita</div></div>
    <div class="kpi"><div class="l">Clientes douradas</div><div class="v" data-count="${DB.clients.filter(isVip).length}">${DB.clients.filter(isVip).length}</div><div class="h">${s.vipAt}+ visitas</div></div>
    <div class="kpi"><div class="l">Prémios</div><div class="v" data-count="${rewardsM}">${rewardsM}</div><div class="h">oferecidas este mês</div></div>
  </div>
  <h2>Últimos 6 meses</h2>
  <div class="card"><div class="chart">${months.map((m, i) => `<div class="c${i === 5 ? ' cur' : ''}" style="--i:${i}"><b>${mrev[i] ? Math.round(mrev[i]) + '€' : ''}</b><i style="height:${Math.max(2, mrev[i] / mx * 100)}%"></i><span>${MONTHS_S[Number(m.slice(5)) - 1]}</span></div>`).join('')}</div>
  <p class="tiny mut" style="margin-top:10px">A faturação conta os valores registados com "+ Carimbo".</p></div>`;
}

/* ---------- MAIS ---------- */
function viewMore() {
  const s = S();
  const open = DB.vouchers.filter(v => !v.used);
  return `<h1>Mais</h1>
  <h2>Ações</h2>
  <div class="card"><div class="stack">
    <button class="btn block" data-act="vaga">${ICON.clock}Vaga de última hora</button>
    <button class="btn block" data-act="newVoucher">${ICON.gift}Criar vale-oferta</button>
  </div></div>

  <h2>Vales-oferta <span class="count">${open.length}</span></h2>
  ${DB.vouchers.length ? DB.vouchers.slice().reverse().map(v => `<div class="card">
    <div class="row between"><b>${esc(v.what)}</b><span class="tag ${v.used ? '' : 'gold'}">${v.used ? 'Usado' : 'Por usar'}</span></div>
    <p class="small mut" style="margin-top:4px">Código ${esc(v.code)} · de ${esc(v.from)} para ${esc(v.to)} · válido até ${fmtDY(v.until)}</p>
    <div class="actions"><button class="btn wa sm" data-act="sendVoucher" data-id="${v.code}">Enviar</button>
    <button class="btn sm" data-act="toggleVoucher" data-id="${v.code}">${v.used ? 'Marcar por usar' : 'Marcar como usado'}</button></div></div>`).join('')
    : '<div class="empty">Ainda não há vales. Ótima prenda de Natal e Dia da Mãe.</div>'}

  <h2>Definições</h2>
  <form class="card" id="settings">
    <label class="f" style="margin-top:0"><span>Nome do salão</span><input class="in" name="salon" value="${esc(s.salon)}"></label>
    <label class="f"><span>O teu nome (assinatura das mensagens)</span><input class="in" name="owner" value="${esc(s.owner)}"></label>
    <label class="f"><span>Telemóvel do salão (WhatsApp)</span><input class="in" name="phone" inputmode="tel" value="${esc(s.phone)}"></label>
    <label class="f"><span>Instagram</span><input class="in" name="instagram" value="${esc(s.instagram)}" placeholder="@michellyhair"></label>
    <label class="f"><span>Link de avaliação no Google</span><input class="in" name="review" value="${esc(s.review)}" placeholder="https://g.page/r/..../review"></label>
    <p class="tiny mut" style="margin-top:6px">No Perfil da Empresa no Google: "Pedir avaliações" → copiar o link.</p>
    <label class="f"><span>Endereço da app (para os links dos cartões)</span><input class="in" name="baseUrl" value="${esc(s.baseUrl)}" placeholder="${esc(baseUrl())}"></label>
    <div class="grid2">
      <label class="f"><span>Meta mensal (€)</span><input class="in" name="goal" type="number" inputmode="numeric" value="${s.goal}"></label>
      <label class="f"><span>Mínimo p/ carimbo (€)</span><input class="in" name="minValue" type="number" inputmode="numeric" value="${s.minValue}"></label>
    </div>
    <label class="f"><span>Mimo de aniversário</span><input class="in" name="bdayGift" value="${esc(s.bdayGift)}"></label>
    <label class="f"><span>Oferta para clientes perdidas</span><input class="in" name="lostOffer" value="${esc(s.lostOffer)}"></label>
    <button class="btn primary block" style="margin-top:24px">Guardar definições</button>
  </form>

  <h2>Conta e cópias</h2>
  <div class="card"><div class="stack">
    <p class="small mut">Entraste como <b>${esc(AUTH ? AUTH.email : '')}</b>. As clientes ficam guardadas na tua conta e aparecem em qualquer telemóvel ou computador onde entres.</p>
    <p class="small${SYNC.dirty ? '' : ' mut'}" id="syncst">${esc(syncTxt())}</p>
    <p class="small mut">${DB.lastBackup ? `Última cópia em ficheiro: ${fmtDY(DB.lastBackup)}.` : 'Ainda não fizeste nenhuma cópia em ficheiro.'} Uma cópia extra de vez em quando (Google Drive, iCloud ou email) nunca faz mal.</p>
    <button class="btn block" data-act="backup">Fazer cópia de segurança</button>
    <label class="btn block" style="cursor:pointer">Restaurar cópia<input type="file" id="restore" accept="application/json,.json" hidden></label>
    <button class="btn block" data-act="changePin">Mudar PIN</button>
    <button class="btn block" data-act="logout">Sair da conta neste dispositivo</button>
    <button class="btn danger block" data-act="wipe">Apagar todos os dados (também na conta)</button>
  </div></div>
  <p class="tiny mut center" style="margin:24px 0 8px">${esc(s.salon)} · fidelização · os dados ficam na tua conta e só tu os vês · versão 16</p>`;
}

/* ---------- folha (bottom sheet) ---------- */
function openSheet(html, onMount) {
  closeSheet(true);
  const bd = document.createElement('div'); bd.className = 'backdrop';
  const sh = document.createElement('div'); sh.className = 'sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="grab"></div>${html}`;
  document.body.append(bd, sh);
  requestAnimationFrame(() => { bd.classList.add('show'); sh.classList.add('show'); document.body.classList.add('sheet-open'); });
  bd.onclick = () => closeSheet();
  $$('[data-close]', sh).forEach(b => b.onclick = () => closeSheet());
  bindView(sh);
  onMount && onMount(sh);
  return sh;
}
function closeSheet(instant) {
  if (!instant) document.body.classList.remove('sheet-open');
  $$('.backdrop,.sheet').forEach(el => {
    if (instant) return el.remove();
    el.classList.remove('show'); setTimeout(() => el.remove(), 450);
  });
}
const catChips = (name, sel) => `<div class="chips" data-chips="${name}">${Object.entries(CATS).map(([k, v]) => `<button type="button" class="chip${k === sel ? ' on' : ''}" data-v="${k}">${v.l}</button>`).join('')}</div><input type="hidden" name="${name}" value="${sel}">`;
function bindChips(sh) {
  $$('[data-chips]', sh).forEach(g => {
    const input = g.nextElementSibling;
    $$('.chip', g).forEach(ch => ch.onclick = () => { $$('.chip', g).forEach(x => x.classList.remove('on')); ch.classList.add('on'); input.value = ch.dataset.v; input.dispatchEvent(new Event('change')); });
  });
}

/* ---------- formulários ---------- */
function clientForm(c) {
  const [bm, bd] = c?.bday ? c.bday.split('-').map(Number) : [0, 0];
  return `
    <label class="f"><span>Nome</span><input class="in" name="name" required value="${esc(c?.name)}" autocomplete="off"></label>
    <label class="f"><span>Telemóvel</span><input class="in" name="phone" required inputmode="tel" value="${esc(c?.phone)}" placeholder="912 345 678" autocomplete="off"></label>
    <label class="f"><span>Aniversário</span><div class="grid2">
      <select class="in" name="bd"><option value="">Dia</option>${Array.from({ length: 31 }, (_, i) => `<option${i + 1 === bd ? ' selected' : ''}>${i + 1}</option>`).join('')}</select>
      <select class="in" name="bm"><option value="">Mês</option>${MONTHS.map((m, i) => `<option value="${i + 1}"${i + 1 === bm ? ' selected' : ''}>${m}</option>`).join('')}</select>
    </div></label>`;
}

/* ---------- ações ---------- */
const ACT = {
  goto: id => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); else toast('Nada por agora nesta lista.'); },
  tab: id => { UI.tab = id; UI.client = null; render(); scrollTo(0, 0); },
  open: id => { UI.client = id; render(); scrollTo(0, 0); },
  back: () => { UI.client = null; render(); },

  newClient() {
    openSheet(`<p class="title">Nova cliente</p>
      <form id="nc">${clientForm()}
        <label class="f"><span>Código de indicação (se veio por uma amiga)</span><input class="in" name="ref" placeholder="Ex.: ANA-7KP" autocapitalize="characters" autocomplete="off"></label>
        <div class="note"><b>RGPD</b> — antes de guardar, pede autorização à cliente. Podes ler-lhe o texto ou enviá-lo por WhatsApp e esperar pelo "SIM".
          <button type="button" class="btn wa sm block" style="margin-top:10px" id="askConsent">Pedir consentimento por WhatsApp</button></div>
        <label class="check"><input type="checkbox" name="cdata" required> A cliente autorizou guardar o nome, telemóvel, aniversário e histórico de serviços.</label>
        <label class="check"><input type="checkbox" name="cmsgs" checked> A cliente aceita receber lembretes e ofertas por WhatsApp.</label>
        <div class="foot"><button class="btn primary block">Guardar cliente</button><button type="button" class="btn ghost block" data-close>Cancelar</button></div>
      </form>`, sh => {
      $('#askConsent', sh).onclick = () => {
        const f = $('#nc', sh); const phone = f.phone.value.trim();
        if (!phone) return toast('Escreve primeiro o telemóvel.');
        openWa(phone, MSG.consent(f.name.value.trim().split(/\s+/)[0]));
      };
      $('#nc', sh).onsubmit = e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target));
        const phone = f.phone.trim();
        if (DB.clients.some(c => phoneIntl(c.phone) === phoneIntl(phone))) return toast('Já existe uma cliente com este telemóvel.');
        const c = {
          id: uid(), name: nameCase(f.name), phone, bday: f.bd && f.bm ? `${pad(f.bm)}-${pad(f.bd)}` : '',
          code: genCode(f.name), stamps: 0, rewards: 0, refs: 0, visits: [], profile: {},
          consent: { data: true, msgs: !!f.cmsgs, date: iso(today()), how: 'registado no salão' },
          created: iso(today()),
        };
        let ref = null; const rc = (f.ref || '').trim().toUpperCase();
        if (rc) {
          ref = DB.clients.find(x => x.code === rc);
          if (!ref) return toast('Código de indicação não encontrado.');
          c.refBy = ref.code; c.stamps = 1;
          c.visits.push({ id: uid(), date: iso(today()), t: Date.now(), cat: 'outro', desc: `Oferta de boas-vindas (indicação de ${first(ref)})`, value: 0, bonus: true, reward: true });
          ref.stamps += 1; ref.refs = (ref.refs || 0) + 1; settle(ref);
          ref.visits.push({ id: uid(), date: iso(today()), t: Date.now(), cat: 'outro', desc: `Indicou ${first(c)}`, value: 0, bonus: true, reward: true });
        }
        DB.clients.push(c); save(); render();
        openSheet(`<p class="title">${esc(first(c))} foi adicionada</p>
          <p class="mut">Código de indicação dela: <b class="gold">${esc(c.code)}</b>${ref ? `<br>Veio pela ${esc(first(ref))}: as duas ganharam 1 carimbo.` : ''}</p>
          <div class="foot">
            <button class="btn primary block" data-act="close" data-id="${c.id}">+ Carimbo desta visita</button>
            ${canMsg(c) ? `<button class="btn wa block" data-act="sendCard" data-id="${c.id}">Enviar cartão por WhatsApp</button>` : ''}
            ${ref && canMsg(ref) ? `<button class="btn wa block" data-act="thankRef" data-id="${ref.id}|${c.id}">Agradecer à ${esc(first(ref))}</button>` : ''}
            <button class="btn ghost block" data-close>Fechar</button></div>`);
      };
    });
  },

  edit(id) {
    const c = byId(id);
    openSheet(`<p class="title">Editar dados</p><form id="ec">${clientForm(c)}
      <div class="foot"><button class="btn primary block">Guardar</button><button type="button" class="btn ghost block" data-close>Cancelar</button></div></form>`, sh => {
      $('#ec', sh).onsubmit = e => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        Object.assign(c, { name: nameCase(f.name), phone: f.phone.trim(), bday: f.bd && f.bm ? `${pad(f.bm)}-${pad(f.bd)}` : '' });
        save(); closeSheet(); render(); toast('Dados atualizados.');
      };
    });
  },

  pickClose() {
    if (!DB.clients.length) return ACT.newClient();
    const renderList = q => {
      const n = q.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
      return DB.clients.filter(c => !n || c.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(n) || c.phone.replace(/\D/g, '').includes(n))
        .sort((a, b) => (hasFuture(b) && b.next.date === iso(today())) - (hasFuture(a) && a.next.date === iso(today())) || a.name.localeCompare(b.name, 'pt'))
        .slice(0, 30).map(c => `<button class="card item" style="width:100%;text-align:left;cursor:pointer" data-act="close" data-id="${c.id}">${avatar(c)}<div class="grow"><div class="who">${esc(c.name)}</div><div class="sub">${esc(c.phone)}</div></div>${stampsHtml(c)}</button>`).join('')
        || '<div class="empty">Nenhuma cliente com esse nome.</div>';
    };
    openSheet(`<p class="title">Quem está a pagar?</p>
      <div class="search"><input class="in" id="pq" placeholder="Procurar cliente" autocomplete="off"></div>
      <div id="pl" style="margin-top:12px">${renderList('')}</div>
      <div class="foot"><button class="btn outline block" data-act="newClient">+ É uma cliente nova</button></div>`, sh => {
      const pq = $('#pq', sh);
      pq.oninput = () => { $('#pl', sh).innerHTML = renderList(pq.value); bindView($('#pl', sh)); };
    });
  },

  close(id) {
    const c = byId(id), s = S();
    const lastCat = (c.next && c.next.cat) || lastPaid(c)?.cat || 'coloracao';
    openSheet(`<p class="title">Fechar conta · ${esc(first(c))}</p>
      <form id="cf">
        <label class="f" style="margin-top:0"><span>Serviço</span>${catChips('cat', lastCat)}</label>
        <label class="f"><span>Descrição (opcional)</span><input class="in" name="desc" placeholder="Ex.: Raiz + corte" value="${esc(c.next?.desc || '')}"></label>
        <div class="grid2">
          <label class="f"><span>Valor (€)</span><input class="in" name="value" type="number" step="0.5" min="0" inputmode="decimal" required placeholder="0"></label>
          <label class="f"><span>Data</span><input class="in" name="date" type="date" value="${iso(today())}" max="${iso(today())}" required></label>
        </div>
        <label class="f"><span>Nota técnica (opcional)</span><input class="in" name="note" placeholder="Ex.: 7.1 + 20 vol, 35 min"></label>
        <p class="small mut" id="stampHint" style="margin-top:12px">Visitas de ${eur(s.minValue)} ou mais ganham 1 carimbo.</p>
        <div class="foot"><button class="btn primary block">Registar visita</button><button type="button" class="btn ghost block" data-close>Cancelar</button></div>
      </form>`, sh => {
      bindChips(sh);
      const f = $('#cf', sh), hint = $('#stampHint', sh);
      f.value.oninput = () => {
        const v = parseFloat(f.value.value) || 0;
        hint.innerHTML = v >= s.minValue ? `<span class="champ">✦ Esta visita ganha 1 carimbo (${Math.min(c.stamps + 1, s.need)}/${s.need}).</span>` : `Abaixo de ${eur(s.minValue)}: regista a visita, mas sem carimbo.`;
      };
      setTimeout(() => f.value.focus(), 300);
      f.onsubmit = e => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(f));
        const value = parseFloat(d.value) || 0;
        const wasVip = isVip(c);
        const stamp = value >= s.minValue;
        c.visits.push({ id: uid(), date: d.date, t: Date.now(), cat: d.cat, desc: d.desc.trim(), note: d.note.trim(), value, stamp });
        sortVisits(c);
        if (stamp) c.stamps += 1;
        const earned = settle(c) > 0;
        if (c.next && c.next.date <= iso(today())) c.next = null;
        c.snooze = null; c.contacted = null;
        save(); render();
        ACT.afterVisit(c.id, { stamp, earned, newVip: !wasVip && isVip(c) });
      };
    });
  },

  afterVisit(id, info) {
    const c = byId(id), s = S(), full = !!info.earned;
    if (full || info.newVip) setTimeout(confetti, 450);
    openSheet(`<p class="title center">${info.stamp ? 'Carimbo <em>adicionado</em>' : 'Visita <em>registada</em>'}</p>
      ${stampsHtml(full ? { stamps: s.need } : c, true)}
      <p class="center mut">${full ? `<b class="champ" style="font-weight:600">Cartão completo!</b> ${esc(first(c))} ganhou um prémio à escolha. O cartão novo começa já${c.stamps ? ` (com ${c.stamps} carimbo)` : ''}.` : `${esc(first(c))} tem ${Math.min(c.stamps, s.need)}/${s.need}. ${missingTxt(c, true)}`}</p>
      ${info.newVip ? `<div class="note center"><b>${esc(first(c))} passou a Cliente Dourada.</b><br>Tem prioridade na agenda a partir de hoje.</div>` : ''}
      <div class="foot">
        ${full ? `<button class="btn primary block" data-act="reward" data-id="${c.id}">${ICON.gift}Oferecer prémio</button>` : ''}
        ${canMsg(c) ? `<button class="btn ${full ? 'wa' : 'gold'} block" data-act="sendCard" data-id="${c.id}">Enviar cartão por WhatsApp</button>` : '<p class="small mut center">Esta cliente não quer receber mensagens.</p>'}
        ${info.newVip && canMsg(c) ? `<button class="btn wa block" data-act="sendVip" data-id="${c.id}">Avisar que é Dourada</button>` : ''}
        ${canMsg(c) ? `<button class="btn outline block" data-act="review" data-id="${c.id}">${ICON.star}Pedir avaliação no Google</button>` : ''}
        <button class="btn block" data-act="appt" data-id="${c.id}">Marcar a próxima visita</button>
        <button class="btn ghost block" data-close>Fechar</button>
      </div>`);
  },

  reward(id) {
    const c = byId(id);
    if (!c.prize) return;
    openSheet(`<p class="title">Prémio da <em>${esc(first(c))}</em></p>
      <p class="mut" style="margin-top:6px">Ela escolhe uma opção. Os carimbos do cartão novo não mudam.</p>
      <div class="foot">${REWARDS.map((r, i) => `<button class="btn ${i ? 'outline' : 'primary'} block" data-act="giveReward" data-id="${c.id}|${i}">${ICON.gift}${esc(r.l)}</button>`).join('')}
      <button class="btn ghost block" data-close>Cancelar</button></div>`);
  },

  giveReward(ids) {
    const [id, i] = ids.split('|'), c = byId(id), s = S(), r = REWARDS[Number(i)];
    if (!c || !r || !c.prize) return;
    c.prize -= 1; c.rewards = (c.rewards || 0) + 1;
    c.visits.push({ id: uid(), date: iso(today()), t: Date.now(), cat: r.cat, desc: `${r.l} (oferta do cartão)`, value: 0, reward: true });
    save(); render(); closeSheet(true); setTimeout(confetti, 300);
    setTimeout(() => openSheet(`<p class="title center">Prémio <em>oferecido</em></p>
      <p class="center mut">${esc(r.l)} oferecido.${c.prize ? ` Ainda tem ${prizeTxt(c.prize)} à espera.` : ''} Cartão atual da ${esc(first(c))}: ${c.stamps}/${s.need}.</p>
      ${stampsHtml(c, true)}
      <div class="note"><b>Este é o melhor momento para pedir uma avaliação no Google:</b> ela acabou de receber um mimo e está contente.</div>
      <div class="foot">
        ${canMsg(c) ? `<button class="btn primary block" data-act="review" data-id="${c.id}">${ICON.star}Pedir avaliação no Google</button>
        <button class="btn wa block" data-act="sendCard" data-id="${c.id}">Enviar o cartão novo</button>` : ''}
        <button class="btn ghost block" data-close>Fechar</button></div>`), 120);
  },

  sendCard(id) { const c = byId(id); openWa(c.phone, MSG.card(c)); },
  sendVip(id) { const c = byId(id); openWa(c.phone, MSG.vip(c)); },
  thankRef(ids) { const [r, f] = ids.split('|').map(byId); openWa(r.phone, MSG.thanksRef(r, f)); },
  review(id) {
    const c = byId(id);
    if (!S().review) { toast('Primeiro põe o link do Google em Mais → Definições.'); return; }
    openWa(c.phone, MSG.review(c)); c.reviewAsked = iso(today()); save();
  },
  recall(id) {
    const c = byId(id); const st = status(c);
    openWa(c.phone, MSG.recall(c, st)); c.contacted = iso(today()); save();
    setTimeout(() => { render(); toast(`Mensagem aberta para a ${first(c)}. Quando ela responder, toca em "Marcar visita".`); }, 400);
  },
  snooze(id) { const c = byId(id); c.snooze = iso(addDays(today(), 7)); save(); render(); toast('Volta a aparecer daqui a uma semana.'); },
  remind(id) { const c = byId(id); openWa(c.phone, MSG.remind(c)); c.next.reminded = true; save(); setTimeout(render, 400); },
  bday(id) { const c = byId(id); openWa(c.phone, MSG.bday(c)); c.bdaySent = today().getFullYear(); save(); setTimeout(render, 400); },
  lost(id) { const c = byId(id); openWa(c.phone, MSG.lost(c, status(c))); c.contacted = iso(today()); save(); setTimeout(render, 400); },

  appt(id) {
    const c = byId(id), n = c.next || {};
    const st = status(c);
    const suggested = n.date || (st.isNew ? iso(addDays(today(), 1)) : iso(st.due < today() ? addDays(today(), 1) : st.due));
    openSheet(`<p class="title">Marcação · ${esc(first(c))}</p>
      ${isVip(c) ? '<div class="note"><b>Cliente Dourada</b> — tem prioridade na agenda.</div>' : ''}
      <form id="af">
        <div class="grid2">
          <label class="f"><span>Dia</span><input class="in" type="date" name="date" required value="${suggested}" min="${iso(today())}"></label>
          <label class="f"><span>Hora</span><input class="in" type="time" name="time" value="${esc(n.time || '')}" step="900"></label>
        </div>
        <label class="f"><span>Serviço</span>${catChips('cat', n.cat || lastPaid(c)?.cat || 'coloracao')}</label>
        <label class="f"><span>Descrição (opcional)</span><input class="in" name="desc" value="${esc(n.desc || '')}" placeholder="Ex.: Raiz + madeixas"></label>
        <div class="foot">
          <button class="btn primary block">Guardar marcação</button>
          ${n.date ? '<button type="button" class="btn danger block" id="delAppt">Desmarcar</button>' : ''}
          <button type="button" class="btn ghost block" data-close>Cancelar</button></div>
      </form>`, sh => {
      bindChips(sh);
      const del = $('#delAppt', sh);
      if (del) del.onclick = () => { c.next = null; save(); closeSheet(); render(); toast('Marcação removida.'); };
      $('#af', sh).onsubmit = e => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
        c.next = { date: d.date, time: d.time, cat: d.cat, desc: d.desc.trim(), reminded: false };
        c.snooze = null; save(); render();
        openSheet(`<p class="title">Marcação <em>guardada</em></p><p class="mut">${fmtLong(c.next.date)}${c.next.time ? ` às ${esc(c.next.time)}` : ''}. Na véspera aparece em <b>Hoje</b> para enviares o lembrete.</p>
          <div class="foot">${canMsg(c) ? `<button class="btn wa block" data-act="confirmAppt" data-id="${c.id}">Enviar confirmação por WhatsApp</button>` : ''}
          <button class="btn ghost block" data-close>Fechar</button></div>`);
      };
    });
  },
  confirmAppt(id) { const c = byId(id); openWa(c.phone, MSG.confirm(c)); },

  vaga() {
    const cands = () => DB.clients.map(c => [c, status(c)]).filter(([c, st]) => !st.isNew && !st.appt && canMsg(c) && st.toDue <= 21 && st.toDue >= -45)
      .sort((a, b) => isVip(b[0]) - isVip(a[0]) || Math.abs(a[1].toDue) - Math.abs(b[1].toDue));
    const list = cands();
    openSheet(`<p class="title">Vaga de última hora</p>
      <p class="mut small">Envia às clientes que estão perto da data de manutenção. As Douradas aparecem primeiro.</p>
      <label class="f"><span>Quando é a vaga?</span><input class="in" id="slot" placeholder="amanhã às 15h" autocomplete="off"></label>
      <div style="margin-top:14px" id="vlist">${list.length ? list.map(([c, st]) => `<div class="card item">${avatar(c)}<div class="grow"><div class="who">${esc(c.name)} ${isVip(c) ? '<span class="tag gold">Dourada</span>' : ''}</div>
        <div class="sub">${svcLabel(st.lv)} · ${st.toDue < 0 ? `${plural(-st.toDue, 'dia', 'dias')} depois da data` : st.toDue === 0 ? 'é hoje a data' : falta(st.toDue, 'dia', 'dias').toLowerCase()}</div></div>
        <button class="btn wa sm" data-vaga="${c.id}">Enviar</button></div>`).join('')
        : '<div class="empty">Não há clientes perto da data de manutenção neste momento.</div>'}</div>
      <div class="foot"><button class="btn ghost block" data-close>Fechar</button></div>`, sh => {
      const slot = $('#slot', sh); setTimeout(() => slot.focus(), 300);
      $$('[data-vaga]', sh).forEach(b => b.onclick = () => {
        if (!slot.value.trim()) { slot.focus(); return toast('Escreve primeiro quando é a vaga.'); }
        const c = byId(b.dataset.vaga);
        openWa(c.phone, MSG.vaga(c, slot.value.trim(), status(c)));
        c.contacted = iso(today()); save();
        b.textContent = 'Enviada'; b.classList.remove('wa'); b.disabled = true;
      });
    });
  },

  newVoucher() {
    const until = iso(addDays(today(), 182));
    openSheet(`<p class="title">Vale-oferta</p>
      <p class="small mut">Recebe o pagamento (MB WAY ou numerário) e cria aqui o vale. Depois envia o link a quem comprou, para ela o oferecer.</p>
      <form id="vf">
        <label class="f"><span>Oferta</span><input class="in" name="what" required placeholder="Ex.: €40 em serviços · ou · Hidratação + brushing"></label>
        <div class="grid2">
          <label class="f"><span>De (quem compra)</span><input class="in" name="from" required></label>
          <label class="f"><span>Para</span><input class="in" name="to" required></label>
        </div>
        <label class="f"><span>Telemóvel de quem compra</span><input class="in" name="phone" inputmode="tel" placeholder="Para lhe enviar o vale"></label>
        <label class="f"><span>Mensagem (opcional)</span><textarea class="in" name="msg" placeholder="Feliz aniversário! Mereces este mimo."></textarea></label>
        <label class="f"><span>Válido até</span><input class="in" type="date" name="until" value="${until}" required></label>
        <div class="foot"><button class="btn primary block">Criar vale</button><button type="button" class="btn ghost block" data-close>Cancelar</button></div>
      </form>`, sh => {
      $('#vf', sh).onsubmit = e => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
        let code; do { code = 'MH-' + Math.random().toString(36).slice(2, 7).toUpperCase(); } while (DB.vouchers.some(v => v.code === code));
        const v = { code, what: d.what.trim(), from: d.from.trim(), to: d.to.trim(), phone: d.phone.trim(), msg: d.msg.trim(), until: d.until, date: iso(today()), used: false };
        DB.vouchers.push(v); save(); render(); ACT.sendVoucher(code);
      };
    });
  },
  sendVoucher(code) {
    const v = DB.vouchers.find(x => x.code === code);
    const link = voucherLink({ c: v.code, w: v.what, f: v.from, to: v.to, m: v.msg, u: v.until });
    const text = `Olá ${v.from.split(/\s+/)[0]}! Aqui está o vale-oferta para a ${v.to}: ${v.what}.\nBasta reencaminhares esta mensagem para ela:\n\n${link}${sig()}`;
    openSheet(`<p class="title">Vale ${esc(v.code)}</p><p class="mut">${esc(v.what)} · para ${esc(v.to)}</p>
      <div class="foot">
        ${v.phone ? `<button class="btn wa block" id="vwa">Enviar a ${esc(v.from)} por WhatsApp</button>` : ''}
        <button class="btn block" id="vshare">Partilhar / copiar link</button>
        <a class="btn outline block" href="${esc(link)}" target="_blank" rel="noopener">Ver o vale</a>
        <button class="btn ghost block" data-close>Fechar</button></div>`, sh => {
      const w = $('#vwa', sh); if (w) w.onclick = () => openWa(v.phone, text);
      $('#vshare', sh).onclick = async () => {
        if (navigator.share) { try { await navigator.share({ title: 'Vale-oferta ' + S().salon, text: `Vale-oferta para ${v.to}: ${v.what}`, url: link }); } catch (e) { /* cancelado */ } }
        else { await navigator.clipboard?.writeText(link); toast('Link copiado.'); }
      };
    });
  },
  toggleVoucher(code) { const v = DB.vouchers.find(x => x.code === code); v.used = !v.used; save(); render(); },

  delVisit(ids) {
    const [cid, vid] = ids.split('|'); const c = byId(cid); const v = c.visits.find(x => x.id === vid);
    if (!confirm('Apagar este registo do histórico?')) return;
    c.visits = c.visits.filter(x => x.id !== vid);
    if (v.stamp || v.bonus) { if (c.stamps > 0) c.stamps -= 1; else if (c.prize) { c.prize -= 1; c.stamps = S().need - 1; } }
    else if (v.reward) { c.prize = (c.prize || 0) + 1; c.rewards = Math.max(0, (c.rewards || 0) - 1); }
    save(); render();
  },
  delClient(id) {
    const c = byId(id);
    if (!confirm(`Apagar definitivamente a ${c.name} e todo o histórico dela? Isto não se pode desfazer.`)) return;
    DB.clients = DB.clients.filter(x => x.id !== id); save(); UI.client = null; render(); toast('Cliente apagada.');
  },
  exportOne(id) {
    const c = byId(id);
    download(`dados-${c.name.replace(/\s+/g, '-').toLowerCase()}.json`, { salao: S().salon, exportado: iso(today()), cliente: c });
  },
  backup() {
    download(`michelly-hair-copia-${iso(today())}.json`, { app: 'mh-fidelizacao', v: 1, data: { ...DB, settings: { ...DB.settings } } });
    DB.lastBackup = iso(today()); save(); render();
  },
  changePin() {
    openSheet(`<p class="title">Mudar PIN</p><form id="pf">
      <label class="f"><span>PIN atual</span><input class="in" name="old" type="password" inputmode="numeric" required></label>
      <label class="f"><span>Novo PIN (4 a 6 números)</span><input class="in" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" required></label>
      <div class="foot"><button class="btn primary block">Guardar</button><button type="button" class="btn ghost block" data-close>Cancelar</button></div></form>`, sh => {
      $('#pf', sh).onsubmit = async e => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        if (await hashPin(f.old) !== S().pinHash) return toast('PIN atual errado.');
        S().pinHash = await hashPin(f.pin); save(); closeSheet(); toast('PIN alterado.');
      };
    });
  },
  newPin() {
    openSheet(`<p class="title">Escolhe um PIN novo</p><form id="npf">
      <label class="f"><span>Novo PIN (4 a 6 números)</span><input class="in" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4,6}" required></label>
      <label class="f"><span>Repetir PIN</span><input class="in" name="pin2" type="password" inputmode="numeric" pattern="[0-9]{4,6}" required></label>
      <div class="foot"><button class="btn primary block">Guardar</button><button type="button" class="btn ghost block" data-close>Agora não</button></div></form>`, sh => {
      $('#npf', sh).onsubmit = async e => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        if (f.pin !== f.pin2) return toast('Os PIN não coincidem.');
        S().pinHash = await hashPin(f.pin); save(); closeSheet(); toast('PIN alterado.');
      };
    });
  },
  async logout() {
    if (SYNC.dirty) {
      await push();
      if (SYNC.dirty && !confirm('Há alterações que ainda não chegaram à conta (falta de rede?). Se saíres agora, perdes essas alterações. Sair mesmo assim?')) return;
    } else if (!confirm('Sair da conta neste dispositivo? As clientes continuam guardadas na conta.')) return;
    try { await sb('/auth/v1/logout', { method: 'POST' }); } catch (e) { /* sai na mesma */ }
    setAuth(null); localStorage.removeItem(LS_KEY); localStorage.removeItem(SYNC_KEY); sessionStorage.removeItem(SS_KEY);
    DB = loadDB(); SYNC = freshSync(); UI.tab = 'hoje'; UI.client = null; renderLogin();
  },
  wipe() {
    if (!confirm('Apagar TODAS as clientes, vales e definições, neste dispositivo e na conta? Faz uma cópia de segurança antes. Isto não se pode desfazer.')) return;
    if (prompt('Escreve APAGAR para confirmar') !== 'APAGAR') return;
    localStorage.removeItem(LS_KEY); sessionStorage.removeItem(SS_KEY); DB = loadDB(); save(); renderSetup();
  },
};

function download(name, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/* formulários do separador "Mais" e da ficha (submit) */
document.addEventListener('submit', e => {
  if (e.target.id === 'settings') {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    Object.assign(S(), {
      salon: f.salon.trim() || 'Michelly Hair', owner: f.owner.trim(), phone: f.phone.trim(), instagram: f.instagram.trim(),
      review: f.review.trim(), baseUrl: f.baseUrl.trim(), goal: Number(f.goal) || 3000, minValue: Number(f.minValue) || 0,
      bdayGift: f.bdayGift.trim(), lostOffer: f.lostOffer.trim(),
    });
    save(); renderApp(); toast('Definições guardadas.');
  }
  if (e.target.id === 'profile') {
    e.preventDefault(); const c = byId(UI.client); c.profile = Object.fromEntries(new FormData(e.target)); save(); toast('Ficha guardada.');
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'msgsok') {
    const c = byId(UI.client); c.consent = c.consent || {}; c.consent.msgs = e.target.checked; c.consent.msgsDate = iso(today()); save();
    toast(e.target.checked ? 'Mensagens autorizadas.' : 'Esta cliente deixa de aparecer nas listas de mensagens.');
  }
  if (e.target.id === 'restore') {
    const file = e.target.files[0]; if (!file) return;
    file.text().then(t => {
      const j = JSON.parse(t); const d = j.data || j;
      if (!d.clients || !d.settings) throw new Error('formato');
      if (!confirm(`Restaurar a cópia com ${d.clients.length} clientes? Os dados atuais são substituídos, também na conta.`)) return;
      localStorage.setItem(LS_KEY, JSON.stringify(d)); DB = loadDB(); save(); renderApp(); toast('Cópia restaurada.');
    }).catch(() => toast('Este ficheiro não é uma cópia válida.'));
  }
});

boot();
