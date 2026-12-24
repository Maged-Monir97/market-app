/* السوبر ماركت — products, prices, stock count, expiry, quick bill.
 * Plain JS, no build step. Data syncs through Supabase (config.js);
 * without config it runs in demo mode on one phone (localStorage). */
(function () {
'use strict';

const CFG = window.APP_CONFIG || {};
const REMOTE = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
const SEED = window.SEED_PRODUCTS || [];
const VERSION = '1.1.0';
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const $ = (s, r = document) => r.querySelector(s);

/* ---------------- storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('mk_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mk_' + k, JSON.stringify(v)); } catch (e) { /* full or blocked */ } },
  del(k) { try { localStorage.removeItem('mk_' + k); } catch (e) {} }
};

const DEFAULTS = { userName: '', shopName: 'سوبر ماركت الكابتن', dangerDays: 7, warnDays: 30, arabicDigits: false, bigText: false };
let settings = Object.assign({}, DEFAULTS, LS.get('settings', {}));
if (settings.shopName === 'السوبر ماركت') settings.shopName = DEFAULTS.shopName;
const PRESET_NAMES = ['هاني', 'رأفت'];
function saveSettings() { LS.set('settings', settings); applySettings(); }
function applySettings() {
  document.documentElement.classList.toggle('big', !!settings.bigText);
  document.title = settings.shopName || DEFAULTS.shopName;
  const h = $('#shopName'); if (h) h.textContent = settings.shopName || DEFAULTS.shopName;
  setHeaderVar();
}
function setHeaderVar() { const hd = $('header.top'); if (hd) document.documentElement.style.setProperty('--hh', hd.offsetHeight + 'px'); }
window.addEventListener('resize', () => setHeaderVar());
const me = () => settings.userName || 'مجهول';

/* ---------------- utils ---------------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function uuid() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
}
const AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
const enDigits = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/[۰-۹]/g, d => FA.indexOf(d));
const digits = s => settings.arabicDigits ? String(s).replace(/[0-9]/g, d => AR[d]) : String(s);
function norm(s) {
  return enDigits(s).toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[()\-_,.]/g, ' ').replace(/\s+/g, ' ').trim();
}
function parseNum(v) {
  if (v == null) return null;
  const s = enDigits(v).replace(/[٫,]/g, '.').replace(/[^\d.\-]/g, '').trim();
  if (s === '' || s === '.' || s === '-') return null;
  const n = Number(s);
  return isFinite(n) ? n : null;
}
const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
function fmtNum(n) {
  if (n == null || n === '' || isNaN(n)) return '—';
  return digits(round2(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
}
const money = n => fmtNum(n) + ' ج';
const numVal = n => (n == null ? '' : String(n));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const nowIso = () => new Date().toISOString();
function parseYmd(s) { if (!s) return null; const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
function daysUntil(s) { const d = parseYmd(s); if (!d) return null; return Math.round((d - parseYmd(today())) / 86400000); }
function fmtDate(s) { const d = parseYmd(s); return d ? digits(d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear()) : '—'; }
function fmtTime(iso) { const d = new Date(iso); let h = d.getHours(); const ap = h < 12 ? 'ص' : 'م'; h = h % 12 || 12; return digits(h + ':' + pad(d.getMinutes())) + ' ' + ap; }
function fmtDT(iso) { const d = new Date(iso); return digits(d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear()) + ' · ' + fmtTime(iso); }
function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'دلوقتي';
  if (m < 60) return 'من ' + digits(m) + ' دقيقة';
  const h = Math.round(m / 60); if (h < 24) return 'من ' + digits(h) + ' ساعة';
  const d = Math.round(h / 24); if (d < 30) return 'من ' + digits(d) + ' يوم';
  return fmtDate(iso);
}
function relDays(d) {
  if (d < 0) return 'منتهي من ' + fmtNum(-d) + ' يوم';
  if (d === 0) return 'بينتهي النهارده';
  if (d === 1) return 'بينتهي بكرة';
  return 'باقي ' + fmtNum(d) + ' يوم';
}
function expStatus(p) {
  if (!p.expiry_date) return null;
  const d = daysUntil(p.expiry_date);
  if (d < 0) return 'expired';
  if (d <= settings.dangerDays) return 'danger';
  if (d <= settings.warnDays) return 'warn';
  return 'ok';
}
const isLow = p => !!p.needs_restock || (p.stock != null && p.min_stock != null && Number(p.stock) <= Number(p.min_stock));
const pLabel = p => p.name + (p.size ? ' ' + p.size : '');
const byName = (a, b) => a.name.localeCompare(b.name, 'ar') || String(a.size || '').localeCompare(String(b.size || ''), 'ar', { numeric: true });
const timers = {};
function debounce(key, fn, ms) { clearTimeout(timers[key]); timers[key] = setTimeout(fn, ms); }
function chunks(a, n) { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; }

const UNITS = ['قطعة', 'كيلو', 'علبة', 'كيس', 'زجاجة', 'كرتونة', 'باكو'];
const CAT_ORDER = ['زيوت وسمن', 'شاي وقهوة', 'بقالة', 'مكرونة وأرز ودقيق', 'معلبات', 'ألبان وأجبان', 'مشروبات وعصائر', 'سجائر', 'حلويات وتسالي', 'مجمدات', 'أوزان (بالكيلو)', 'منظفات', 'صابون', 'مناديل', 'حفاضات وعناية', 'متفرقات'];

const ICON = {
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  clip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 12h6M9 16h4"/></svg>',
  bill: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>',
  dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h2l2.5 11h11L21 7H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="18" cy="19" r="1.5"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13l-7 7-9-9V4h7z"/><circle cx="8" cy="8" r="1.5"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 6h6l2 2h10v11H3z"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 015 .5c0 2-2.5 2-2.5 4M12 17h.01"/></svg>'
};

/* ---------------- state ---------------- */
const S = {
  products: LS.get('products', []),
  counts: LS.get('counts', []),
  countItems: LS.get('countItems', {}),   // countId -> { productId: item }
  sales: LS.get('sales', []),
  priceHistory: LS.get('priceHistory', []),
  outbox: LS.get('outbox', []),
  bill: LS.get('bill', { items: [], paid: '' }),
  tab: 'products', sub: null,
  query: '', cat: 'الكل',
  expMode: 'alerts', expQuery: '',
  cQuery: '', cCat: 'الكل', cMissing: false,
  salesPeriod: 'today',
  online: navigator.onLine, netErr: false, syncing: false, session: null, lastSync: null
};

let persistTimer = null;
function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    LS.set('products', S.products);
    LS.set('counts', S.counts.slice(0, 30));
    const keep = new Set(S.counts.slice(0, 30).map(c => c.id));
    const ci = {}; for (const k in S.countItems) if (keep.has(k)) ci[k] = S.countItems[k];
    LS.set('countItems', ci);
    LS.set('sales', S.sales);
    LS.set('priceHistory', S.priceHistory.slice(0, 300));
  }, 250);
}

const byDesc = k => (a, b) => String(b[k] || '').localeCompare(String(a[k] || ''));
function upsertArr(arr, row) { const i = arr.findIndex(r => r.id === row.id); if (i >= 0) arr[i] = Object.assign({}, arr[i], row); else arr.push(row); }
function applyRow(table, row) {
  if (table === 'products') upsertArr(S.products, row);
  else if (table === 'stock_counts') { upsertArr(S.counts, row); S.counts.sort(byDesc('started_at')); }
  else if (table === 'stock_count_items') { const m = S.countItems[row.count_id] || (S.countItems[row.count_id] = {}); m[row.product_id] = Object.assign({}, m[row.product_id], row); }
  else if (table === 'sales') { upsertArr(S.sales, row); S.sales.sort(byDesc('created_at')); }
  else if (table === 'price_history') { upsertArr(S.priceHistory, row); S.priceHistory.sort(byDesc('changed_at')); }
}
function removeRows(table, m) {
  if (table === 'products') S.products = S.products.filter(r => r.id !== m.id);
  else if (table === 'stock_counts') { S.counts = S.counts.filter(r => r.id !== m.id); delete S.countItems[m.id]; }
  else if (table === 'stock_count_items') { if (m.product_id) { if (S.countItems[m.count_id]) delete S.countItems[m.count_id][m.product_id]; } else delete S.countItems[m.count_id]; }
  else if (table === 'sales') S.sales = S.sales.filter(r => r.id !== m.id);
}

const PRODUCT_FIELDS = ['id', 'name', 'size', 'category', 'unit', 'sell_price', 'buy_price', 'stock', 'min_stock', 'expiry_date', 'no_expiry', 'needs_restock', 'notes', 'created_at', 'updated_at', 'updated_by'];
function cleanProduct(p) {
  const o = {}; for (const k of PRODUCT_FIELDS) if (p[k] !== undefined) o[k] = p[k];
  o.name = String(o.name || '').trim(); o.size = String(o.size || '').trim();
  o.category = String(o.category || '').trim() || 'أخرى'; o.unit = o.unit || 'قطعة'; o.notes = o.notes || '';
  o.no_expiry = !!o.no_expiry; o.needs_restock = !!o.needs_restock; o.expiry_date = o.expiry_date || null;
  return o;
}

/* --- writes: apply locally right away, queue for the server --- */
function write(table, rows) {
  rows = Array.isArray(rows) ? rows : [rows];
  if (!rows.length) return;
  rows.forEach(r => applyRow(table, r));
  persist();
  if (REMOTE) {
    const onConflict = table === 'stock_count_items' ? 'count_id,product_id' : undefined;
    for (const c of chunks(rows, 200)) {
      const key = c.length === 1 ? table + ':' + (table === 'stock_count_items' ? c[0].count_id + '|' + c[0].product_id : c[0].id) : null;
      enqueue({ op: 'upsert', table, rows: c, onConflict, key });
    }
  }
  refreshView();
}
function del(table, match) {
  removeRows(table, match); persist();
  if (REMOTE) enqueue({ op: 'delete', table, match });
  refreshView();
}
function saveProduct(row, prev) {
  const p = cleanProduct(Object.assign({}, row, { updated_at: nowIso(), updated_by: me() }));
  if (!prev && !p.created_at) p.created_at = p.updated_at;
  write('products', p);
  if (prev && (prev.sell_price == null ? null : Number(prev.sell_price)) !== (p.sell_price == null ? null : Number(p.sell_price))) {
    write('price_history', { id: uuid(), product_id: p.id, product_name: pLabel(p), old_price: prev.sell_price, new_price: p.sell_price, changed_by: me(), changed_at: nowIso() });
  }
  return p;
}

/* ---------------- sync (Supabase) ---------------- */
let sb = null, channel = null, flushing = false;

function enqueue(op) {
  op.qid = uuid();
  if (op.key) {
    const start = flushing ? 1 : 0;
    for (let i = S.outbox.length - 1; i >= start; i--) if (S.outbox[i].key === op.key && S.outbox[i].op === 'upsert') S.outbox.splice(i, 1);
  }
  S.outbox.push(op); LS.set('outbox', S.outbox); renderStatus();
  setTimeout(flush, 30);
}
const isNetErr = e => !navigator.onLine || /fetch|network|timeout|load failed|abort|jwt|ECONN|502|503|504/i.test(String((e && (e.message || e.code)) || e));

async function runOp(op) {
  let res;
  if (op.op === 'upsert') res = await sb.from(op.table).upsert(op.rows, op.onConflict ? { onConflict: op.onConflict } : undefined);
  else if (op.op === 'delete') { let q = sb.from(op.table).delete(); for (const k in op.match) q = q.eq(k, op.match[k]); res = await q; }
  if (res && res.error) throw res.error;
}
async function flush() {
  if (!REMOTE || !sb || !S.session || flushing || !S.outbox.length) return;
  flushing = true; renderStatus();
  try {
    while (S.outbox.length) {
      const op = S.outbox[0];
      try { await runOp(op); S.netErr = false; }
      catch (e) {
        if (isNetErr(e)) { S.netErr = true; break; }
        console.error('sync error', e, op);
        toast('مقدرناش نحفظ تعديل على السيرفر: ' + (e.message || e), 'bad');
      }
      S.outbox.shift(); LS.set('outbox', S.outbox);
    }
  } finally { flushing = false; renderStatus(); }
}
function reapplyOutbox(table) {
  for (const op of S.outbox) {
    if (op.table !== table) continue;
    if (op.op === 'upsert') op.rows.forEach(r => applyRow(table, r));
    else if (op.op === 'delete') removeRows(table, op.match);
  }
}
async function fetchRows(table, build, limit) {
  const out = [], size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await build(sb.from(table).select('*')).range(from, from + size - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < size || (limit && out.length >= limit)) break;
  }
  return out;
}
async function fetchProducts() { S.products = await fetchRows('products', q => q.order('name')); reapplyOutbox('products'); }
async function fetchCounts() { S.counts = await fetchRows('stock_counts', q => q.order('started_at', { ascending: false }), 100); reapplyOutbox('stock_counts'); }
async function fetchCountItems(cid) {
  const rows = await fetchRows('stock_count_items', q => q.eq('count_id', cid));
  const m = {}; rows.forEach(r => { m[r.product_id] = r; }); S.countItems[cid] = m;
  reapplyOutbox('stock_count_items');
}
async function fetchSales() {
  const since = new Date(); since.setDate(since.getDate() - 62); since.setHours(0, 0, 0, 0);
  S.sales = await fetchRows('sales', q => q.gte('created_at', since.toISOString()).order('created_at', { ascending: false }), 5000);
  reapplyOutbox('sales');
}
async function fetchPriceHistory(productId) {
  if (!sb || !S.session) return;
  let q = sb.from('price_history').select('*').order('changed_at', { ascending: false }).limit(productId ? 50 : 300);
  if (productId) q = q.eq('product_id', productId);
  const { data, error } = await q;
  if (error) throw error;
  data.forEach(r => applyRow('price_history', r));
}
const openCounts = () => S.counts.filter(c => c.status === 'open');
function afterFetch() { persist(); refreshView(); }
function safe(p) { return p.catch(e => { console.warn(e); if (isNetErr(e)) { S.netErr = true; renderStatus(); } }); }

async function fetchAll() {
  if (!sb || !S.session || S.syncing) return;
  S.syncing = true; renderStatus();
  try {
    await Promise.all([
      fetchProducts(),
      fetchCounts().then(() => Promise.all(openCounts().map(c => fetchCountItems(c.id)))),
      fetchSales()
    ]);
    S.lastSync = Date.now(); S.netErr = false;
  } catch (e) {
    console.warn(e);
    if (isNetErr(e)) S.netErr = true; else toast('خطأ في تحميل البيانات: ' + (e.message || e), 'bad');
  } finally { S.syncing = false; afterFetch(); renderStatus(); }
}
function subscribe() {
  if (!sb) return;
  if (channel) sb.removeChannel(channel);
  const on = (table, fn) => ({ event: '*', schema: 'public', table });
  channel = sb.channel('market-db')
    .on('postgres_changes', on('products'), () => debounce('rt-p', () => safe(fetchProducts().then(afterFetch)), 700))
    .on('postgres_changes', on('stock_counts'), () => debounce('rt-c', () => safe(fetchCounts().then(() => Promise.all(openCounts().map(c => fetchCountItems(c.id)))).then(afterFetch)), 700))
    .on('postgres_changes', on('stock_count_items'), payload => {
      const cid = (payload.new && payload.new.count_id) || (payload.old && payload.old.count_id);
      if (cid) debounce('rt-ci' + cid, () => safe(fetchCountItems(cid).then(afterFetch)), 800);
    })
    .on('postgres_changes', on('sales'), () => debounce('rt-s', () => safe(fetchSales().then(afterFetch)), 900))
    .subscribe();
}
async function initRemote() {
  if (sb) return true;
  try {
    const mod = await import(SUPABASE_JS);
    sb = mod.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data } = await sb.auth.getSession();
    S.session = data.session;
    sb.auth.onAuthStateChange((ev, session) => {
      const had = !!S.session; S.session = session;
      if (had && !session) boot();
    });
    return true;
  } catch (e) { console.warn('supabase load failed', e); sb = null; return false; }
}

/* ---------------- modal / dialog / toast ---------------- */
const modalStack = [];
// Android back button closes the top sheet / sub-page. Our own history entries are
// tracked so a quick close-then-open never steps back out of the app.
let depth = 0, pendingBack = 0, wantPush = 0;
function pushEntry() { if (pendingBack) { wantPush++; return; } try { history.pushState({ mk: ++depth }, ''); } catch (e) {} }
function popEntry() {
  if (wantPush) { wantPush--; return; }
  if (depth <= 0) return;
  pendingBack++; depth--;
  try { history.back(); } catch (e) { pendingBack--; }
}
function openModal(inner, opts) {
  opts = opts || {};
  const wrap = document.createElement('div');
  wrap.className = 'modal ' + (opts.cls || 'sheet');
  wrap.innerHTML = '<div class="backdrop"></div><div class="panel">' + inner + '</div>';
  $('#modal-root').appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  wrap.querySelector('.backdrop').addEventListener('click', () => closeModal());
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeModal(); });
  modalStack.push({ el: wrap, onClose: opts.onClose });
  pushEntry();
  return wrap;
}
function closeModal(fromPop) {
  const m = modalStack.pop(); if (!m) return;
  m.el.classList.remove('open'); m.el.classList.add('closing');
  setTimeout(() => m.el.remove(), 200);
  if (m.onClose) m.onClose();
  if (!fromPop) popEntry();
}
window.addEventListener('popstate', () => {
  if (pendingBack) {
    pendingBack--;
    if (!pendingBack) while (wantPush) { wantPush--; try { history.pushState({ mk: ++depth }, ''); } catch (e) {} }
    return;
  }
  depth = Math.max(0, depth - 1);
  if (modalStack.length) closeModal(true);
  else if (S.tab === 'more' && S.sub) { S.sub = null; mountView(); }
});
function dialog(o) {
  return new Promise(res => {
    let done = false;
    const acts = o.actions || [{ label: 'تمام', value: true, cls: 'pri' }];
    const el = openModal('<div class="dlg"><h3>' + esc(o.title) + '</h3><div class="dlg-body">' + (o.body || '') + '</div><div class="dlg-actions">' +
      acts.map((a, i) => '<button class="btn ' + (a.cls || '') + '" data-i="' + i + '">' + esc(a.label) + '</button>').join('') + '</div></div>',
      { cls: 'center', onClose: () => { if (!done) { done = true; res(null); } } });
    el.querySelector('.dlg-actions').addEventListener('click', e => {
      const b = e.target.closest('button[data-i]'); if (!b) return;
      const a = acts[+b.dataset.i]; let v = a.value;
      if (typeof v === 'function') { v = v(el); if (v === false) return; }
      done = true; res(v); closeModal();
    });
    if (o.onMount) o.onMount(el);
    const f = el.querySelector('input:not([type=checkbox])'); if (f && o.focus !== false) setTimeout(() => f.focus(), 250);
  });
}
const confirmDlg = (title, body, ok, danger) => dialog({ title, body: '<p>' + body + '</p>', actions: [{ label: ok || 'تمام', value: true, cls: danger ? 'bad' : 'pri' }, { label: 'لأ، رجوع', value: false }] });
function toast(msg, kind) {
  const t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
  $('#toast-root').appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, kind === 'bad' ? 4500 : 2400);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('اتنسخ ✓'); }
  catch (e) { dialog({ title: 'انسخ النص', body: '<textarea style="width:100%;min-height:200px;border:1px solid #ddd;border-radius:10px;padding:8px">' + esc(text) + '</textarea>', focus: false }); }
}
function shareWhatsApp(text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank'); }
function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
const csv = rows => '﻿' + rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');

/* ---------------- price list PDF ----------------
 * Each A4 page is drawn on a canvas (the browser shapes Arabic and lays out RTL correctly), then
 * the pages are packed into a PDF by a tiny writer below — no library, works offline.
 * Two price tables per page, side by side, read right column first. Arabic-Indic digits throughout. */
const PDF_W = 1654, PDF_H = 2339;              // A4 at 200 dpi
const arNum = n => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2, useGrouping: true }).format(n);
const arDigits = s => String(s).replace(/[0-9]/g, d => AR[d]);

async function exportPriceList() {
  const items = S.products.filter(p => p && p.name).slice().sort(byName);
  if (!items.length) { toast('مفيش أصناف لسه', 'bad'); return; }
  toast('بيتجهّز ملف الـ PDF…');
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.all(['400', '600', '700', '800'].map(w => document.fonts.load(w + ' 30px Cairo', 'قائمة ٠١٢')).concat([document.fonts.ready])).catch(() => {});
    }
    const pages = drawPriceListPages(items);
    const jpegs = [];
    for (const c of pages) jpegs.push(await canvasJpeg(c));
    const blob = buildPdf(jpegs, PDF_W, PDF_H);
    const name = 'price-list-' + today() + '.pdf';
    const file = typeof File === 'function' ? new File([blob], name, { type: 'application/pdf' }) : null;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (ios && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'قائمة الأسعار' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    toast('اتعمل ملف PDF ✓ (' + digits(pages.length) + ' صفحة)');
  } catch (err) {
    console.warn(err); toast('حصلت مشكلة في عمل الملف', 'bad');
  }
}

function drawPriceListPages(items) {
  const W = PDF_W, H = PDF_H, k = W / 1240;     // design on a 1240-wide grid
  const M = 64 * k, GAP = 34 * k;
  const HEAD = 188 * k, FOOT = 72 * k, TH = 52 * k, RH = 40 * k;
  const colW = (W - 2 * M - GAP) / 2;
  const numW = 64 * k, priceW = 130 * k;
  const perCol = Math.floor((H - HEAD - FOOT - TH - 8 * k) / RH);
  const perPage = perCol * 2;
  const total = Math.ceil(items.length / perPage);
  const C = { pri: '#17694a', pri2: '#0e4f37', soft: '#eef6f1', line: '#dfe7e2', ink: '#1c2721', muted: '#6b756e', zebra: '#f6f9f7' };
  const font = (w, px) => w + ' ' + Math.round(px * k) + 'px Cairo, "Noto Naskh Arabic", "Segoe UI", Tahoma, sans-serif';
  const shop = settings.shopName || DEFAULTS.shopName;
  const d = new Date();
  const dateTxt = arDigits(d.getDate() + ' / ' + (d.getMonth() + 1) + ' / ' + d.getFullYear());
  const pages = [];

  for (let pi = 0; pi < total; pi++) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.direction = 'rtl'; x.textBaseline = 'middle';

    // ---- header
    x.fillStyle = C.pri; x.fillRect(0, 0, W, 14 * k);
    x.textAlign = 'right'; x.fillStyle = C.ink; x.font = font(800, 52);
    x.fillText(shop, W - M, 74 * k);
    x.fillStyle = C.pri; x.font = font(700, 30);
    x.fillText('قائمة الأسعار', W - M, 132 * k);
    x.textAlign = 'left'; x.fillStyle = C.muted; x.font = font(600, 22);
    x.direction = 'rtl';
    x.fillText('التاريخ: ' + dateTxt, M, 78 * k);
    x.fillText('عدد الأصناف: ' + arNum(items.length), M, 120 * k);
    x.strokeStyle = C.line; x.lineWidth = 2 * k;
    x.beginPath(); x.moveTo(M, HEAD - 22 * k); x.lineTo(W - M, HEAD - 22 * k); x.stroke();

    // ---- two tables: right column first, then left
    const slice = items.slice(pi * perPage, (pi + 1) * perPage);
    for (let ci = 0; ci < 2; ci++) {
      const rows = slice.slice(ci * perCol, (ci + 1) * perCol);
      if (!rows.length) continue;
      const right = W - M - ci * (colW + GAP), left = right - colW;
      const top = HEAD;
      // header row
      roundRect(x, left, top, colW, TH, 10 * k, C.pri);
      x.fillStyle = '#fff'; x.font = font(700, 21);
      x.textAlign = 'center'; x.fillText('م', right - numW / 2, top + TH / 2);
      x.textAlign = 'right'; x.fillText('الصنف', right - numW - 10 * k, top + TH / 2);
      x.textAlign = 'center'; x.fillText('السعر (ج)', left + priceW / 2, top + TH / 2);
      // body
      rows.forEach((p, ri) => {
        const y = top + TH + ri * RH, cy = y + RH / 2;
        if (ri % 2 === 1) { x.fillStyle = C.zebra; x.fillRect(left, y, colW, RH); }
        x.fillStyle = C.muted; x.font = font(600, 17); x.textAlign = 'center';
        x.fillText(arNum(pi * perPage + ci * perCol + ri + 1), right - numW / 2, cy);
        // name (+ size, lighter), shrunk to fit then ellipsized
        const nameRight = right - numW - 10 * k, nameMax = colW - numW - priceW - 22 * k;
        drawName(x, arDigits(p.name), p.size ? arDigits(p.size) : '', nameRight, cy, nameMax, k, C, font);
        x.textAlign = 'center'; x.direction = 'rtl';
        const price = p.sell_price == null || p.sell_price === '' ? null : Number(p.sell_price);
        x.fillStyle = price == null ? C.muted : C.ink; x.font = font(700, 20);
        x.fillText(price == null ? '—' : arNum(round2(price)), left + priceW / 2, cy);
        x.strokeStyle = C.line; x.lineWidth = 1 * k;
        x.beginPath(); x.moveTo(left, y + RH); x.lineTo(right, y + RH); x.stroke();
      });
      // column separators + frame
      const bottom = top + TH + rows.length * RH;
      x.strokeStyle = C.line; x.lineWidth = 1.2 * k;
      x.beginPath();
      x.moveTo(right - numW, top + TH); x.lineTo(right - numW, bottom);
      x.moveTo(left + priceW, top + TH); x.lineTo(left + priceW, bottom);
      x.stroke();
      x.lineWidth = 1.6 * k; x.strokeStyle = '#cfdad3';
      x.beginPath(); x.moveTo(left, top + TH); x.lineTo(left, bottom); x.lineTo(right, bottom); x.lineTo(right, top + TH); x.stroke();
    }

    // ---- footer
    x.strokeStyle = C.line; x.lineWidth = 1.5 * k;
    x.beginPath(); x.moveTo(M, H - FOOT); x.lineTo(W - M, H - FOOT); x.stroke();
    x.fillStyle = C.muted; x.font = font(600, 19); x.textAlign = 'center';
    x.fillText('صفحة ' + arNum(pi + 1) + ' من ' + arNum(total), W / 2, H - FOOT / 2);
    x.textAlign = 'right'; x.fillText(shop, W - M, H - FOOT / 2);
    x.textAlign = 'left'; x.fillText(dateTxt, M, H - FOOT / 2);
    pages.push(cv);
  }
  return pages;
}

function drawName(x, name, size, rightX, cy, maxW, k, C, font) {
  x.direction = 'rtl'; x.textAlign = 'right';
  let px = 20;
  const fit = () => {
    x.font = font(600, px); const nw = x.measureText(name).width;
    x.font = font(400, px * 0.82); const sw = size ? x.measureText('  ' + size).width : 0;
    return { nw, sw };
  };
  let m = fit();
  while (m.nw + m.sw > maxW && px > 15) { px -= 1; m = fit(); }
  let shown = name;
  if (m.nw + m.sw > maxW) {
    x.font = font(600, px);
    const room = maxW - m.sw - x.measureText('…').width;
    while (shown.length > 1 && x.measureText(shown).width > room) shown = shown.slice(0, -1);
    shown = shown.trim() + '…';
  }
  x.font = font(600, px); x.fillStyle = C.ink;
  x.fillText(shown, rightX, cy);
  if (size) {
    const w = x.measureText(shown).width;
    x.font = font(400, px * 0.82); x.fillStyle = C.muted;
    x.fillText(size, rightX - w - 10 * k, cy);
  }
}

function roundRect(x, l, t, w, h, r, fill) {
  x.beginPath();
  x.moveTo(l + r, t); x.lineTo(l + w - r, t); x.quadraticCurveTo(l + w, t, l + w, t + r);
  x.lineTo(l + w, t + h); x.lineTo(l, t + h); x.lineTo(l, t + r); x.quadraticCurveTo(l, t, l + r, t);
  x.closePath(); x.fillStyle = fill; x.fill();
}

function canvasJpeg(cv) {
  return new Promise((res, rej) => cv.toBlob(b => b ? b.arrayBuffer().then(buf => res(new Uint8Array(buf)), rej) : rej(new Error('toBlob')), 'image/jpeg', 0.9));
}

/** Minimal PDF writer: one full-page JPEG per page (A4 portrait). */
function buildPdf(jpegs, pxW, pxH) {
  const PW = 595.28, PH = 841.89;
  const enc = new TextEncoder(); const parts = []; let len = 0; const offsets = [];
  const put = s => { const b = typeof s === 'string' ? enc.encode(s) : s; parts.push(b); len += b.length; };
  put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  const n = jpegs.length;
  const kids = jpegs.map((_, i) => (3 + i * 3) + ' 0 R').join(' ');
  offsets[1] = len; put('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = len; put('2 0 obj\n<< /Type /Pages /Kids [' + kids + '] /Count ' + n + ' >>\nendobj\n');
  jpegs.forEach((img, i) => {
    const pg = 3 + i * 3, ct = pg + 1, im = pg + 2;
    offsets[pg] = len;
    put(pg + ' 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im' + i + ' ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>\nendobj\n');
    const content = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im' + i + ' Do Q';
    offsets[ct] = len;
    put(ct + ' 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream\nendobj\n');
    offsets[im] = len;
    put(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pxW + ' /Height ' + pxH + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n');
    put(img); put('\nendstream\nendobj\n');
  });
  const count = 3 + n * 3;
  const xref = len;
  let xr = 'xref\n0 ' + count + '\n0000000000 65535 f \n';
  for (let i = 1; i < count; i++) xr += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  put(xr + 'trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------------- product helpers ---------------- */
function allCategories() {
  const set = new Set(S.products.map(p => p.category || 'أخرى'));
  const ordered = CAT_ORDER.filter(c => set.has(c));
  const rest = [...set].filter(c => !CAT_ORDER.includes(c)).sort((a, b) => a.localeCompare(b, 'ar'));
  return ordered.concat(rest);
}
function searchProducts(list, query) {
  const toks = norm(query).split(' ').filter(Boolean);
  if (!toks.length) return list.slice().sort(byName);
  const out = [];
  for (const p of list) {
    const n = norm(p.name), h = n + ' ' + norm(p.size) + ' ' + norm(p.category) + ' ' + norm(p.notes);
    if (!toks.every(t => h.includes(t))) continue;
    const score = n.startsWith(toks[0]) ? 0 : (n.split(' ').some(w => w.startsWith(toks[0])) ? 1 : 2);
    out.push([score, p]);
  }
  return out.sort((a, b) => a[0] - b[0] || byName(a[1], b[1])).map(x => x[1]);
}
function filterByCat(list, cat) {
  if (!cat || cat === 'الكل') return list;
  if (cat === '__low') return list.filter(isLow);
  if (cat === '__noprice') return list.filter(p => p.sell_price == null);
  if (cat === '__review') return list.filter(p => /راجع/.test(p.notes || ''));
  return list.filter(p => (p.category || 'أخرى') === cat);
}
function priceHtml(p) {
  if (p.sell_price == null) return '<span class="noprice">بدون سعر</span>';
  return fmtNum(p.sell_price) + '<small>' + (p.unit === 'كيلو' ? 'ج/كيلو' : 'ج') + '</small>';
}
function expTag(p) {
  const st = expStatus(p); if (!st || st === 'ok') return '';
  const d = daysUntil(p.expiry_date);
  return '<span class="tag ' + (st === 'warn' ? 'warn' : 'bad') + '">' + (st === 'expired' ? 'منتهي' : relDays(d)) + '</span>';
}
function stockTag(p) {
  if (p.stock == null) return '';
  return Number(p.stock) <= 0 ? '<span class="tag bad">الكمية خلصت</span>' : '<span class="tag ok">موجود ' + fmtNum(p.stock) + '</span>';
}
function productRow(p) {
  return '<button class="prow" data-id="' + esc(p.id) + '"><div class="pmain"><div class="pname">' + esc(p.name) +
    (p.size ? ' <span class="psize">' + esc(p.size) + '</span>' : '') + '</div><div class="psub">' + esc(p.category || '') +
    expTag(p) + stockTag(p) + (isLow(p) ? '<span class="tag info">ناقص</span>' : '') + (/راجع/.test(p.notes || '') ? '<span class="tag warn">راجع</span>' : '') +
    '</div></div><div class="pprice">' + priceHtml(p) + '</div></button>';
}
const salesOn = day => S.sales.filter(s => ymd(new Date(s.created_at)) === day);
function seedRemaining() { const ids = new Set(S.products.map(p => p.id)); return SEED.filter(s => !ids.has(s.id)); }
function importSeed(silent) {
  const t = nowIso();
  const rows = seedRemaining().map(s => cleanProduct({ id: s.id, name: s.name, size: s.size, category: s.category, unit: s.unit, sell_price: s.sell_price, notes: s.notes || '', created_at: t, updated_at: t, updated_by: me() }));
  if (!rows.length) { if (!silent) toast('أصناف الدفتر متضافة قبل كده'); return 0; }
  write('products', rows);
  if (!silent) toast('اتضاف ' + digits(rows.length) + ' صنف ✓');
  return rows.length;
}

/* ================= views ================= */
const TABS = [
  { id: 'products', label: 'الأصناف', icon: ICON.box },
  { id: 'expiry', label: 'الصلاحية', icon: ICON.clock },
  { id: 'count', label: 'الجرد', icon: ICON.clip },
  { id: 'bill', label: 'الفاتورة', icon: ICON.bill },
  { id: 'more', label: 'المزيد', icon: ICON.dots }
];

function renderShell() {
  $('#app').innerHTML =
    '<div class="shell"><header class="top"><h1 id="shopName"></h1><button class="status" id="status"></button></header>' +
    (REMOTE ? '' : '<div class="demo-bar">نسخة تجريبية: البيانات محفوظة على الجهاز ده بس.</div>') +
    '<main id="view"></main></div>' +
    '<nav class="tabs"><div class="in">' + TABS.map(t => '<button data-tab="' + t.id + '">' + t.icon + '<span>' + t.label + '</span><i class="badge" hidden></i></button>').join('') + '</div></nav>';
  applySettings();
  $('nav.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
  $('#status').addEventListener('click', showSyncInfo);
  renderStatus();
}
function go(tab, sub) {
  while (modalStack.length) closeModal();
  if (S.sub) popEntry();
  S.tab = tab; S.sub = null;
  if (sub) openSub(sub); else mountView();
  window.scrollTo(0, 0);
}
function openSub(sub) { if (!S.sub) pushEntry(); S.tab = 'more'; S.sub = sub; mountView(); window.scrollTo(0, 0); }
function mountView() {
  const old = $('#view'); if (!old) return;
  const el = old.cloneNode(false); old.replaceWith(el);
  VIEWS[S.tab].mount(el); updateNav();
}
function refreshView() {
  if (!$('#view')) return;
  const v = VIEWS[S.tab]; if (v && v.update) v.update();
  updateNav();
}
function updateNav() {
  document.querySelectorAll('nav.tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  const n = S.products.filter(p => { const s = expStatus(p); return s === 'expired' || s === 'danger'; }).length;
  const eb = $('nav.tabs [data-tab="expiry"] .badge');
  if (eb) { eb.hidden = !n; eb.textContent = digits(n > 99 ? '99+' : n); }
  const cb = $('nav.tabs [data-tab="count"] .badge');
  if (cb) { cb.hidden = !openCounts().length; cb.className = 'badge dotonly'; cb.textContent = ''; }
}
function renderStatus() {
  const b = $('#status'); if (!b) return;
  let cls = '', txt = 'متزامن';
  if (!REMOTE) { cls = 'demo'; txt = 'تجريبي'; }
  else if (!S.online || S.netErr || !sb) { cls = 'off'; txt = 'مفيش نت' + (S.outbox.length ? ' (' + digits(S.outbox.length) + ')' : ''); }
  else if (S.outbox.length || S.syncing || flushing) { cls = 'wait'; txt = S.outbox.length ? 'بيحفظ ' + digits(S.outbox.length) : 'بيحدّث…'; }
  b.innerHTML = '<span class="dot ' + cls + '"></span>' + txt;
}
function showSyncInfo() {
  let body;
  if (!REMOTE) body = '<p>التطبيق شغال في الوضع التجريبي، والبيانات محفوظة على الجهاز ده بس.</p><p class="muted sm">علشان الموبايلات التلاتة يشوفوا نفس البيانات لازم يتربط بـ Supabase (ملف config.js).</p>';
  else body = '<div class="kv"><span>الإنترنت</span><b>' + (S.online && !S.netErr ? 'شغال' : 'مفيش') + '</b></div>' +
    '<div class="kv"><span>تعديلات مستنية تتبعت</span><b>' + digits(S.outbox.length) + '</b></div>' +
    '<div class="kv"><span>آخر تحديث</span><b>' + (S.lastSync ? ago(new Date(S.lastSync).toISOString()) : '—') + '</b></div>' +
    '<p class="muted sm" style="margin-top:10px">لو النت فصل، التعديلات بتتحفظ على الموبايل وبتتبعت لوحدها أول ما يرجع.</p>';
  dialog({ title: 'حالة المزامنة', body, actions: REMOTE ? [{ label: 'حدّث دلوقتي', cls: 'pri', value: 'sync' }, { label: 'قفل', value: null }] : [{ label: 'تمام', value: null, cls: 'pri' }] })
    .then(v => { if (v === 'sync') { flush(); fetchAll(); } });
}

/* ---------- Products ---------- */
const ProductsView = {
  limit: 150,
  mount(el) {
    this.limit = 150;
    el.innerHTML =
      '<div class="sticky-tools"><div class="search"><span class="ic">' + ICON.search + '</span>' +
      '<input id="pq" type="search" enterkeyhint="search" placeholder="دوّر على صنف… (زيت، رودس، شاي)" autocomplete="off" value="' + esc(S.query) + '">' +
      '<button class="x" id="pqx" aria-label="مسح" ' + (S.query ? '' : 'hidden') + '>✕</button></div><div class="chips" id="pcats"></div></div>' +
      '<div id="palerts"></div><div id="plist" class="list"></div>' +
      '<button class="fab" id="padd">' + ICON.plus + '<span>صنف جديد</span></button>';
    const q = $('#pq');
    q.addEventListener('input', () => { S.query = q.value; $('#pqx').hidden = !q.value; this.limit = 150; this.update(); window.scrollTo(0, 0); });
    q.addEventListener('keydown', e => { if (e.key === 'Enter') q.blur(); });
    $('#pqx').onclick = () => { S.query = ''; q.value = ''; $('#pqx').hidden = true; this.update(); q.focus(); };
    $('#pcats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; S.cat = b.dataset.cat; this.limit = 150; this.update(); window.scrollTo(0, 0); });
    el.addEventListener('click', e => {
      const r = e.target.closest('.prow[data-id]'); if (r) return openProduct(r.dataset.id);
      const g = e.target.closest('[data-go]');
      if (g) { const t = g.dataset.go; if (t === 'expiry') go('expiry'); else if (t === 'low') openSub('restock'); else if (t === 'sales') openSub('sales'); else if (t === 'seed') importSeed(); return; }
      if (e.target.closest('#pmore')) { this.limit += 300; this.renderList(); }
    });
    $('#padd').onclick = () => openProduct(null);
    this.update();
    const on = $('#pcats .chip.on'); if (on && on.scrollIntoView) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  },
  update() { this.renderCats(); this.renderAlerts(); this.renderList(); },
  renderCats() {
    const c = $('#pcats'); if (!c) return;
    const cnt = {}; S.products.forEach(p => { const k = p.category || 'أخرى'; cnt[k] = (cnt[k] || 0) + 1; });
    const low = S.products.filter(isLow).length, np = S.products.filter(p => p.sell_price == null).length, rv = S.products.filter(p => /راجع/.test(p.notes || '')).length;
    const chip = (k, label, n, extra) => '<button class="chip ' + (S.cat === k ? 'on ' : '') + (extra || '') + '" data-cat="' + esc(k) + '">' + esc(label) + '<b>' + digits(n) + '</b></button>';
    let h = chip('الكل', 'الكل', S.products.length);
    allCategories().forEach(k => { h += chip(k, k, cnt[k] || 0); });
    if (low) h += chip('__low', 'ناقص', low, 'warnc');
    if (np) h += chip('__noprice', 'بدون سعر', np, 'warnc');
    if (rv) h += chip('__review', 'محتاج مراجعة', rv, 'warnc');
    c.innerHTML = h;
  },
  renderAlerts() {
    const el = $('#palerts'); if (!el) return;
    if (S.query || S.cat !== 'الكل' || !S.products.length) { el.innerHTML = ''; return; }
    const exp = S.products.filter(p => { const s = expStatus(p); return s === 'expired' || s === 'danger'; }).length;
    const low = S.products.filter(isLow).length;
    const tday = salesOn(today()).reduce((a, s) => a + Number(s.total || 0), 0);
    el.innerHTML = '<div class="stats">' +
      '<button class="stat ' + (exp ? 'bad' : 'ok') + '" data-go="expiry"><b>' + digits(exp) + '</b><span>صلاحية قربت/خلصت</span></button>' +
      '<button class="stat ' + (low ? 'info' : 'ok') + '" data-go="low"><b>' + digits(low) + '</b><span>نواقص</span></button>' +
      '<button class="stat ok" data-go="sales"><b>' + fmtNum(tday) + '</b><span>مبيعات النهارده (ج)</span></button></div>';
  },
  renderList() {
    const el = $('#plist'); if (!el) return;
    if (!S.products.length) {
      el.innerHTML = '<div class="empty"><b>مفيش أصناف لسه</b>ضيف أصناف الدفتر مرة واحدة، أو ضيف صنف جديد.<br><br>' +
        (SEED.length ? '<button class="btn pri" data-go="seed">ضيف أصناف الدفتر (' + digits(seedRemaining().length) + ' صنف)</button>' : '') + '</div>';
      return;
    }
    const list = searchProducts(filterByCat(S.products, S.cat), S.query);
    if (!list.length) {
      el.innerHTML = S.query ? '<div class="empty"><b>مفيش صنف بالاسم ده</b>جرّب كلمة تانية، أو ضيفه كصنف جديد.<br><br><button class="btn pri" id="addFromQ">+ ضيف "' + esc(S.query) + '"</button></div>' : '<div class="empty">مفيش أصناف هنا</div>';
      const b = $('#addFromQ'); if (b) b.onclick = () => openProduct(null, { name: S.query });
      return;
    }
    el.innerHTML = (S.query ? '<div class="muted sm" style="padding:0 2px 6px">' + digits(list.length) + ' نتيجة</div>' : '') +
      list.slice(0, this.limit).map(productRow).join('') +
      (list.length > this.limit ? '<div class="more-rows"><button class="btn" id="pmore">اعرض الباقي (' + digits(list.length - this.limit) + ')</button></div>' : '');
  }
};

function openProduct(id, preset) {
  const prev = id ? S.products.find(p => p.id === id) : null;
  if (id && !prev) return toast('الصنف ده اتمسح');
  const defCat = (S.cat && S.cat !== 'الكل' && S.cat.indexOf('__') !== 0) ? S.cat : '';
  const p = prev ? Object.assign({}, prev) : Object.assign({ id: uuid(), name: '', size: '', category: defCat, unit: 'قطعة', sell_price: null, buy_price: null, stock: null, min_stock: null, expiry_date: null, no_expiry: false, needs_restock: false, notes: '' }, preset || {});
  const el = openModal(
    '<div class="sheet-head"><h3>' + (prev ? 'تعديل صنف' : 'صنف جديد') + '</h3><button class="icon-btn" data-close aria-label="قفل">✕</button></div>' +
    '<form class="form" id="pf" autocomplete="off" novalidate>' +
    '<label class="fld"><span>اسم الصنف *</span><input name="name" value="' + esc(p.name) + '" placeholder="مثلا: زيت كريستال عباد"></label>' +
    '<div class="row2"><label class="fld"><span>الحجم / الكمية</span><input name="size" value="' + esc(p.size) + '" placeholder="400 جرام، 1 لتر…"></label>' +
    '<label class="fld"><span>بيتباع بـ</span><select name="unit">' + UNITS.concat(UNITS.includes(p.unit) ? [] : [p.unit]).map(u => '<option ' + (u === p.unit ? 'selected' : '') + '>' + esc(u) + '</option>').join('') + '</select></label></div>' +
    '<label class="fld"><span>القسم</span><input name="category" list="catlist" value="' + esc(p.category) + '" placeholder="اختار أو اكتب قسم جديد"><datalist id="catlist">' + allCategories().map(c => '<option value="' + esc(c) + '">').join('') + '</datalist></label>' +
    '<div class="row2"><label class="fld big"><span>سعر البيع (جنيه)</span><input name="sell_price" inputmode="decimal" value="' + esc(numVal(p.sell_price)) + '" placeholder="0"></label>' +
    '<label class="fld"><span>سعر الشراء (اختياري)</span><input name="buy_price" inputmode="decimal" value="' + esc(numVal(p.buy_price)) + '" placeholder="—"></label></div>' +
    '<div class="hint" id="margin"></div>' +
    '<div class="fld"><span>تاريخ الصلاحية</span><div class="date-row"><input type="date" name="expiry_date" value="' + esc(p.expiry_date || '') + '"><button type="button" class="btn sm" data-act="clear-date">مسح</button></div><div class="hint" id="exphint"></div>' +
    '<label class="check"><input type="checkbox" name="no_expiry" ' + (p.no_expiry ? 'checked' : '') + '> الصنف ده مالوش تاريخ صلاحية</label></div>' +
    '<div class="row2"><label class="fld"><span>الكمية الموجودة</span><input name="stock" inputmode="decimal" value="' + esc(numVal(p.stock)) + '" placeholder="من آخر جرد"></label>' +
    '<label class="fld"><span>نبّهني لو قلّ عن</span><input name="min_stock" inputmode="decimal" value="' + esc(numVal(p.min_stock)) + '" placeholder="—"></label></div>' +
    (prev ? '<button type="button" class="btn wide" data-act="stockin">📦 إضافة كمية — بضاعة جديدة وصلت</button>' : '') +
    '<label class="check toggle"><input type="checkbox" name="needs_restock" ' + (p.needs_restock ? 'checked' : '') + '> ناقص — محتاجين نجيبه</label>' +
    '<label class="fld"><span>ملاحظات</span><textarea name="notes" rows="2">' + esc(p.notes || '') + '</textarea></label>' +
    (prev && prev.updated_at ? '<div class="meta">آخر تعديل: ' + esc(prev.updated_by || '—') + ' · ' + ago(prev.updated_at) + '</div>' : '') +
    '<div class="sheet-actions"><button class="btn pri wide" type="submit">حفظ</button>' +
    (prev ? '<div class="row-btns"><button type="button" class="btn" data-act="dup">نسخ كحجم تاني</button><button type="button" class="btn" data-act="hist">سجل الأسعار</button><button type="button" class="btn bad-o" data-act="del">حذف</button></div>' : '') +
    '</div></form>', { cls: 'sheet' });
  const f = el.querySelector('#pf');
  const upd = () => {
    const sp = parseNum(f.sell_price.value), bp = parseNum(f.buy_price.value), m = el.querySelector('#margin');
    if (sp != null && bp != null && bp > 0) { const pr = sp - bp; m.className = 'hint ' + (pr >= 0 ? 'ok' : 'bad'); m.textContent = 'المكسب في القطعة: ' + money(pr) + ' (' + digits(Math.round(pr / bp * 100)) + '%)'; }
    else { m.textContent = ''; }
    const eh = el.querySelector('#exphint'), d = f.expiry_date.value ? daysUntil(f.expiry_date.value) : null;
    if (d == null) { eh.textContent = ''; eh.className = 'hint'; }
    else { eh.textContent = relDays(d); eh.className = 'hint ' + (d < 0 || d <= settings.dangerDays ? 'bad' : d <= settings.warnDays ? 'warn' : 'ok'); }
  };
  f.addEventListener('input', upd); f.addEventListener('change', upd); upd();
  if (!prev) setTimeout(() => f.name.focus(), 250);
  f.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'clear-date') { f.expiry_date.value = ''; upd(); }
    else if (act === 'dup') { closeModal(); setTimeout(() => openProduct(null, { name: p.name, category: p.category, unit: p.unit }), 250); }
    else if (act === 'hist') showPriceHistory(p);
    else if (act === 'stockin') { if (await stockInDialog(prev)) closeModal(); }
    else if (act === 'del') {
      if (await confirmDlg('حذف الصنف؟', 'هيتمسح "' + esc(pLabel(p)) + '" من كل الموبايلات.', 'احذف', true)) { del('products', { id: p.id }); closeModal(); toast('اتمسح'); }
    }
  });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const v = {
      name: f.name.value.trim(), size: f.size.value.trim(), unit: f.unit.value, category: f.category.value.trim(),
      sell_price: parseNum(f.sell_price.value), buy_price: parseNum(f.buy_price.value),
      expiry_date: f.expiry_date.value || null, no_expiry: f.no_expiry.checked,
      stock: parseNum(f.stock.value), min_stock: parseNum(f.min_stock.value),
      needs_restock: f.needs_restock.checked, notes: f.notes.value.trim()
    };
    if (!v.name) { toast('اكتب اسم الصنف', 'bad'); f.name.focus(); return; }
    const key = norm(v.name) + '|' + norm(v.size);
    const dup = S.products.find(x => x.id !== p.id && norm(x.name) + '|' + norm(x.size) === key);
    if (dup && !(await confirmDlg('الصنف ده موجود', '"' + esc(pLabel(dup)) + '" موجود قبل كده بسعر ' + money(dup.sell_price) + '. تحفظه برضه؟', 'احفظ برضه'))) return;
    saveProduct(Object.assign({}, p, v), prev);
    closeModal(); toast('اتحفظ ✓');
  });
}

async function showPriceHistory(p) {
  const render = () => {
    const rows = S.priceHistory.filter(h => !p || h.product_id === p.id);
    return rows.length ? rows.slice(0, 100).map(h => '<div class="kv"><span>' + (p ? '' : '<b>' + esc(h.product_name) + '</b><br>') + '<span class="muted sm">' + esc(h.changed_by || '') + ' · ' + fmtDT(h.changed_at) + '</span></span><b style="white-space:nowrap">' + fmtNum(h.old_price) + ' ← ' + fmtNum(h.new_price) + '</b></div>').join('')
      : '<p class="muted">مفيش تغييرات في السعر متسجلة.</p>';
  };
  const el = openModal('<div class="sheet-head"><h3>' + (p ? 'سجل أسعار: ' + esc(pLabel(p)) : 'سجل تغيير الأسعار') + '</h3><button class="icon-btn" data-close>✕</button></div><div class="pad"><div class="card" id="phlist">' + render() + '</div></div>', { cls: 'sheet' });
  if (REMOTE) { try { await fetchPriceHistory(p && p.id); persist(); const l = el.querySelector('#phlist'); if (l) l.innerHTML = render(); } catch (e) { /* offline: show cached */ } }
}

/* ---------- Expiry ---------- */
function setExpiryDialog(p) {
  dialog({
    title: 'تاريخ صلاحية جديد', body: '<p class="muted sm">' + esc(pLabel(p)) + '</p><label class="fld"><span>التاريخ المكتوب على العبوة</span><input type="date" id="nd" value=""></label>',
    actions: [{ label: 'حفظ', cls: 'pri', value: el => { const v = el.querySelector('#nd').value; if (!v) { toast('اختار التاريخ', 'bad'); return false; } return v; } }, { label: 'رجوع', value: null }]
  }).then(v => { if (v) { saveProduct(Object.assign({}, p, { expiry_date: v, no_expiry: false }), p); toast('اتحفظ ✓'); } });
}
function stockInDialog(p, opts) {
  opts = opts || {};
  return dialog({
    title: opts.title || 'إضافة كمية (بضاعة جديدة)',
    body: '<p class="muted sm">' + esc(pLabel(p)) + ' · الموجود دلوقتي: <b>' + (p.stock == null ? 'مش متسجل' : fmtNum(p.stock)) + '</b></p>' +
      '<label class="fld"><span>الكمية اللي وصلت' + (p.unit === 'كيلو' ? ' (بالكيلو)' : '') + (opts.optional ? ' (اختياري)' : '') + '</span><input id="sq" inputmode="decimal" placeholder="0"></label>' +
      '<div class="quick" id="sqq">' + [1, 6, 12, 24].map(n => '<button type="button" data-n="' + n + '">+' + digits(n) + '</button>').join('') + '</div>' +
      '<div class="row2"><label class="fld"><span>تاريخ الصلاحية الجديد</span><input id="se" type="date"></label>' +
      '<label class="fld"><span>سعر الشراء</span><input id="sb" inputmode="decimal" placeholder="اختياري" value="' + esc(numVal(p.buy_price)) + '"></label></div>' +
      '<div class="hint ok" id="sh"></div>',
    onMount(el) {
      const sq = el.querySelector('#sq'), sh = el.querySelector('#sh');
      const show = () => { const q = parseNum(sq.value); sh.textContent = q ? 'الموجود هيبقى: ' + fmtNum((Number(p.stock) || 0) + q) : ''; };
      sq.addEventListener('input', show);
      el.querySelector('#sqq').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; sq.value = round2((parseNum(sq.value) || 0) + Number(b.dataset.n)); show(); });
    },
    actions: [{ label: opts.ok || 'إضافة', cls: 'pri', value: el => {
      const q = parseNum(el.querySelector('#sq').value);
      if ((!q || q <= 0) && !opts.optional) { toast('اكتب الكمية اللي وصلت', 'bad'); return false; }
      return { q: q > 0 ? q : 0, e: el.querySelector('#se').value || null, b: parseNum(el.querySelector('#sb').value) };
    } }, { label: 'رجوع', value: null }]
  }).then(v => {
    if (!v) return false;
    const cur = S.products.find(x => x.id === p.id) || p;
    const upd = { needs_restock: false };
    if (v.q > 0) upd.stock = round2((Number(cur.stock) || 0) + v.q);
    if (v.e) { upd.expiry_date = v.e; upd.no_expiry = false; }
    if (v.b != null) upd.buy_price = v.b;
    saveProduct(Object.assign({}, cur, upd), cur);
    toast(v.q > 0 ? 'اتضاف ' + fmtNum(v.q) + ' — الموجود دلوقتي: ' + fmtNum(upd.stock) + ' ✓' : 'اتشال من النواقص ✓');
    return true;
  });
}
const ExpiryView = {
  mode: null,
  mount(el) {
    this.el = el; this.mode = null;
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a, p = S.products.find(x => x.id === b.dataset.id);
      if (a === 'missing') { S.expMode = 'missing'; this.update(); window.scrollTo(0, 0); }
      else if (a === 'back') { S.expMode = 'alerts'; this.update(); window.scrollTo(0, 0); }
      else if (a === 'later') { this.showLater = !this.showLater; this.update(); }
      else if (!p) return;
      else if (a === 'new') setExpiryDialog(p);
      else if (a === 'open') openProduct(p.id);
      else if (a === 'gone') {
        if (await confirmDlg('الصنف خلص؟', 'هنمسح تاريخ الصلاحية ونحطه في النواقص علشان يتجاب.', 'تمام'))
          { saveProduct(Object.assign({}, p, { expiry_date: null, needs_restock: true }), p); toast('اتضاف للنواقص ✓'); }
      } else if (a === 'none') { saveProduct(Object.assign({}, p, { no_expiry: true }), p); }
    });
    el.addEventListener('change', e => {
      const i = e.target.closest('input[type=date][data-id]'); if (!i || !i.value) return;
      const p = S.products.find(x => x.id === i.dataset.id); if (!p) return;
      saveProduct(Object.assign({}, p, { expiry_date: i.value, no_expiry: false }), p); toast('اتحفظ ✓');
    });
    this.update();
  },
  update() {
    if (this.mode !== S.expMode) {
      this.mode = S.expMode;
      if (S.expMode === 'missing') {
        this.el.innerHTML = '<div class="subhead"><button class="back" data-a="back" aria-label="رجوع">' + ICON.back + '</button><h2>حط تواريخ الصلاحية</h2></div>' +
          '<div class="sticky-tools" style="padding-top:4px"><div class="search"><span class="ic">' + ICON.search + '</span><input id="eq" type="search" placeholder="دوّر…" value="' + esc(S.expQuery) + '"></div></div>' +
          '<p class="muted sm" style="margin:0 16px 8px">اختار التاريخ لكل صنف وهيتحفظ على طول. الأصناف اللي مالهاش صلاحية (زي الحجارة) دوس "مالوش".</p><div id="elist"></div>';
        $('#eq').addEventListener('input', e => { S.expQuery = e.target.value; this.renderMissing(); });
      } else this.el.innerHTML = '<div id="elist"></div>';
    }
    if (S.expMode === 'missing') this.renderMissing(); else this.renderAlerts();
  },
  renderMissing() {
    const el = $('#elist'); if (!el) return;
    if (document.activeElement && document.activeElement.type === 'date' && el.contains(document.activeElement)) return;
    const list = searchProducts(S.products.filter(p => !p.expiry_date && !p.no_expiry), S.expQuery);
    el.innerHTML = list.length ? list.slice(0, 200).map(p =>
      '<div class="erow"><div class="pmain"><div class="pname">' + esc(p.name) + (p.size ? ' <span class="psize">' + esc(p.size) + '</span>' : '') + '</div><div class="psub">' + esc(p.category || '') + '</div></div>' +
      '<div class="acts"><input type="date" data-id="' + esc(p.id) + '" aria-label="تاريخ الصلاحية"><button class="btn sm" data-a="none" data-id="' + esc(p.id) + '">مالوش</button></div></div>').join('')
      : '<div class="empty"><b>كل الأصناف ليها تاريخ ✓</b></div>';
  },
  renderAlerts() {
    const el = $('#elist'); if (!el) return;
    const rows = S.products.filter(p => p.expiry_date).map(p => ({ p, d: daysUntil(p.expiry_date) })).sort((a, b) => a.d - b.d);
    const groups = [
      { t: 'منتهي الصلاحية', cls: 'bad', r: rows.filter(x => x.d < 0) },
      { t: 'خلال ' + digits(settings.dangerDays) + ' أيام', cls: 'bad', r: rows.filter(x => x.d >= 0 && x.d <= settings.dangerDays) },
      { t: 'خلال ' + digits(settings.warnDays) + ' يوم', cls: 'warn', r: rows.filter(x => x.d > settings.dangerDays && x.d <= settings.warnDays) }
    ];
    const later = rows.filter(x => x.d > settings.warnDays);
    const missing = S.products.filter(p => !p.expiry_date && !p.no_expiry).length;
    const row = x => {
      const cls = x.d < 0 || x.d <= settings.dangerDays ? 'bad' : x.d <= settings.warnDays ? 'warn' : '';
      return '<div class="erow"><div class="pmain" data-a="open" data-id="' + esc(x.p.id) + '"><div class="pname">' + esc(x.p.name) + (x.p.size ? ' <span class="psize">' + esc(x.p.size) + '</span>' : '') + '</div>' +
        '<div class="when ' + cls + '">' + relDays(x.d) + ' <span class="muted sm">(' + fmtDate(x.p.expiry_date) + ')</span></div></div>' +
        '<div class="acts"><button class="btn sm pri" data-a="new" data-id="' + esc(x.p.id) + '">تاريخ جديد</button><button class="btn sm" data-a="gone" data-id="' + esc(x.p.id) + '">خلص</button></div></div>';
    };
    let h = '';
    const any = groups.some(g => g.r.length);
    if (!any) h += '<div class="empty"><b>مفيش أصناف قربت تخلص صلاحيتها ✓</b>' + (rows.length ? 'كل الأصناف اللي ليها تاريخ لسه بدري عليها.' : 'لسه مفيش تواريخ متسجلة.') + '</div>';
    groups.forEach(g => { if (g.r.length) h += '<div class="sec-title ' + g.cls + '">' + g.t + ' <span class="n">' + digits(g.r.length) + '</span></div>' + g.r.map(row).join(''); });
    if (later.length) {
      h += '<div class="sec-title">لسه بدري عليها <span class="n">' + digits(later.length) + '</span></div>';
      h += this.showLater ? later.map(row).join('') : '<div style="padding:0 16px"><button class="btn wide" data-a="later">اعرضهم</button></div>';
    }
    if (missing) h += '<div class="pad"><div class="card"><b>' + digits(missing) + ' صنف من غير تاريخ صلاحية</b><p class="muted sm" style="margin:4px 0 10px">حط التواريخ مرة واحدة علشان التطبيق ينبهك قبل ما تخلص.</p><button class="btn pri wide" data-a="missing">حط التواريخ بسرعة</button></div></div>';
    h += '<p class="muted sm center">التنبيه الأحمر قبل ' + digits(settings.dangerDays) + ' أيام والأصفر قبل ' + digits(settings.warnDays) + ' يوم — تقدر تغيّرهم من الإعدادات.</p>';
    el.innerHTML = h;
  }
};

/* ---------- Stock count (الجرد) ---------- */
const openCount = () => openCounts().sort(byDesc('started_at'))[0] || null;
function countTotals(cid) {
  const pm = new Map(S.products.map(p => [p.id, p]));
  const items = Object.values(S.countItems[cid] || {});
  let sell = 0, buy = 0, noPrice = 0, noBuy = 0, pieces = 0;
  for (const it of items) {
    const p = pm.get(it.product_id), q = Number(it.qty) || 0;
    const sp = p ? p.sell_price : it.sell_price, bp = p ? p.buy_price : it.buy_price;
    pieces += q;
    if (q > 0) { if (sp == null) noPrice++; else sell += q * sp; if (bp == null) noBuy++; else buy += q * bp; }
  }
  return { sell, buy, noPrice, noBuy, counted: items.length, items, pieces };
}
const CountView = {
  key: null,
  mount(el) { this.el = el; this.key = null; this.update(); },
  update() {
    const oc = openCount(), key = oc ? 'open:' + oc.id : 'none';
    if (this.key !== key) { this.key = key; if (oc) this.mountOpen(oc); else this.mountNone(); }
    else if (oc) this.patch(oc); else this.renderHistory();
  },
  mountNone() {
    this.el.innerHTML = '<div class="pad"><div class="card"><b style="font-size:1.1rem">جرد جديد</b><p class="muted sm" style="margin:6px 0 12px">بتكتب عدد كل صنف موجود في المحل، والتطبيق بيحسب إجمالي قيمة البضاعة لوحده. تقدروا تقسموا الأقسام وكل واحد يجرد من موبايله في نفس الوقت.</p>' +
      '<button class="btn pri wide" id="cstart">ابدأ جرد جديد</button></div></div><div class="sec-title">الجرد اللي فات</div><div id="chist" class="list"></div>';
    $('#cstart').onclick = () => {
      if (!S.products.length) return toast('ضيف أصناف الأول', 'bad');
      const c = { id: uuid(), status: 'open', started_at: nowIso(), created_by: me(), total_sell: 0, total_buy: 0, items_count: 0, missing_price_count: 0, note: '' };
      S.countItems[c.id] = {}; S.cQuery = ''; S.cCat = 'الكل'; S.cMissing = false;
      write('stock_counts', c); toast('بدأ الجرد ✓');
    };
    $('#chist').addEventListener('click', e => { const r = e.target.closest('[data-cid]'); if (r) openCountDetail(r.dataset.cid); });
    this.renderHistory();
  },
  renderHistory() {
    const el = $('#chist'); if (!el) return;
    const closed = S.counts.filter(c => c.status === 'closed').sort(byDesc('closed_at'));
    el.innerHTML = closed.length ? closed.map((c, i) => {
      const prev = closed[i + 1]; let diff = '';
      if (prev) { const d = Number(c.total_sell) - Number(prev.total_sell); diff = '<div class="sm ' + (d >= 0 ? 'diff-up' : 'diff-down') + '">' + (d >= 0 ? '▲ ' : '▼ ') + money(Math.abs(d)) + ' عن اللي قبله</div>'; }
      return '<button class="hist-row" data-cid="' + esc(c.id) + '"><div class="pmain"><div class="pname">' + fmtDate(c.closed_at || c.started_at) + '</div><div class="psub">' + digits(c.items_count || 0) + ' صنف · ' + esc(c.closed_by || c.created_by || '') + '</div>' + diff + '</div><div class="amt">' + money(c.total_sell) + '</div></button>';
    }).join('') : '<div class="empty">لسه مفيش جرد متقفل.</div>';
  },
  mountOpen(oc) {
    const extra = openCounts().length > 1;
    this.el.innerHTML =
      '<div class="muted sm" style="padding:10px 16px 0">جرد مفتوح من ' + fmtDT(oc.started_at) + ' · ' + esc(oc.created_by || '') + '</div><div class="muted sm" id="ctotal2" style="padding:0 16px"></div>' +
      '<div class="sticky-tools count-head"><div class="ch-row"><div class="ch-total" id="ctotal"></div><div class="sm muted" id="cprogtxt"></div></div><div class="progress"><i id="cprog"></i></div>' +
      '<div class="search" style="margin-top:8px"><span class="ic">' + ICON.search + '</span><input id="cq" type="search" placeholder="دوّر على صنف…" value="' + esc(S.cQuery) + '" autocomplete="off"></div>' +
      '<div class="chips" id="ccats"></div></div><label class="check sm" style="padding:0 16px"><input type="checkbox" id="cmiss" ' + (S.cMissing ? 'checked' : '') + '> اعرض اللي لسه متعدّش بس</label>' +
      (extra ? '<div class="pad"><div class="card" style="background:var(--warn-bg)">فيه أكتر من جرد مفتوح في نفس الوقت. اقفلوا واحد بس، والتاني امسحوه من "إلغاء الجرد" بعد ما تقفلوا الأول.</div></div>' : '') +
      '<div id="clist" class="list"></div>' +
      '<div class="count-foot"><button class="btn pri wide" id="cclose">إنهاء الجرد وحساب الإجمالي</button><button class="btn bad-o wide" id="ccancel">إلغاء الجرد</button></div>';
    $('#cq').addEventListener('input', e => { S.cQuery = e.target.value; this.renderList(oc); });
    $('#cmiss').addEventListener('change', e => { S.cMissing = e.target.checked; this.renderList(oc); });
    $('#ccats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; S.cCat = b.dataset.cat; this.renderCats(); this.renderList(oc); });
    $('#cclose').onclick = () => closeCount(oc.id);
    $('#ccancel').onclick = async () => {
      if (await confirmDlg('إلغاء الجرد؟', 'كل الأرقام اللي اتكتبت في الجرد ده هتتمسح.', 'امسح الجرد', true)) { del('stock_counts', { id: oc.id }); toast('اتلغى'); }
    };
    const list = $('#clist');
    list.addEventListener('click', e => {
      const b = e.target.closest('.qb'); if (!b) return;
      const row = b.closest('[data-pid]'), inp = row.querySelector('input');
      const cur = parseNum(inp.value) || 0, nv = Math.max(0, round2(cur + Number(b.dataset.d)));
      inp.value = nv; this.pending.delete(row.dataset.pid); clearTimeout(timers['cq-' + row.dataset.pid]);
      this.liveRow(oc.id, row.dataset.pid, nv); this.setQty(oc.id, row.dataset.pid, nv);
    });
    this.pending = new Set();
    const commit = (pid, inp) => { if (!this.pending.has(pid)) return; clearTimeout(timers['cq-' + pid]); this.pending.delete(pid); this.setQty(oc.id, pid, parseNum(inp.value)); };
    list.addEventListener('input', e => {
      const inp = e.target.closest('input'); if (!inp) return;
      const pid = inp.closest('[data-pid]').dataset.pid;
      this.pending.add(pid); this.liveRow(oc.id, pid, inp.value);
      debounce('cq-' + pid, () => commit(pid, inp), 500);
    });
    list.addEventListener('focusout', e => { const inp = e.target.closest('.qty input'); if (inp) commit(inp.closest('[data-pid]').dataset.pid, inp); });
    list.addEventListener('focusin', e => { const i = e.target.closest('input'); if (i) setTimeout(() => i.select(), 0); });
    list.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return; const inp = e.target.closest('input'); if (!inp) return;
      e.preventDefault(); const all = [...list.querySelectorAll('.qty input')]; const n = all[all.indexOf(inp) + 1]; if (n) n.focus(); else inp.blur();
    });
    this.renderCats(); this.renderList(oc);
  },
  renderCats() {
    const el = $('#ccats'); if (!el) return;
    el.innerHTML = ['الكل'].concat(allCategories()).map(c => '<button class="chip ' + (S.cCat === c ? 'on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('');
  },
  rows(oc) {
    const items = S.countItems[oc.id] || {};
    let list = searchProducts(filterByCat(S.products, S.cCat), S.cQuery);
    if (S.cMissing) list = list.filter(p => !items[p.id]);
    return list;
  },
  renderList(oc) {
    const el = $('#clist'); if (!el) return;
    const items = S.countItems[oc.id] || {}, list = this.rows(oc);
    this.shown = list.map(p => p.id).join(',');
    el.innerHTML = list.length ? list.map(p => {
      const it = items[p.id], q = it ? it.qty : null;
      return '<div class="crow ' + (it ? 'done' : '') + '" data-pid="' + esc(p.id) + '"><div class="cinfo"><div class="pname">' + esc(p.name) + (p.size ? ' <span class="psize">' + esc(p.size) + '</span>' : '') + '</div>' +
        '<div class="psub">' + (p.sell_price == null ? '<span class="noprice">بدون سعر</span>' : money(p.sell_price) + (p.unit === 'كيلو' ? ' للكيلو' : '')) + ' <span class="cline">' + lineTxt(q, p) + '</span></div></div>' +
        '<div class="qty"><button class="qb" data-d="1" aria-label="زوّد">+</button><input inputmode="decimal" value="' + esc(numVal(q)) + '" placeholder="0" aria-label="العدد"><button class="qb" data-d="-1" aria-label="قلّل">−</button></div></div>';
    }).join('') : '<div class="empty">' + (S.cMissing ? '<b>كل الأصناف هنا اتعدّت ✓</b>' : 'مفيش أصناف') + '</div>';
    this.patchHead(oc);
  },
  liveRow(cid, pid, raw) {
    const row = $('#clist [data-pid="' + CSS.escape(pid) + '"]'); if (!row) return;
    const p = S.products.find(x => x.id === pid); const q = parseNum(raw);
    row.querySelector('.cline').textContent = lineTxt(q, p);
  },
  setQty(cid, pid, q) {
    const p = S.products.find(x => x.id === pid); if (!p) return;
    if (q == null) { if ((S.countItems[cid] || {})[pid]) del('stock_count_items', { count_id: cid, product_id: pid }); return; }
    const cur = (S.countItems[cid] || {})[pid];
    if (cur && Number(cur.qty) === q) return;
    write('stock_count_items', { count_id: cid, product_id: pid, product_name: p.name, size: p.size || '', unit: p.unit, category: p.category, qty: q, sell_price: p.sell_price, buy_price: p.buy_price, updated_by: me(), updated_at: nowIso() });
  },
  patchHead(oc) {
    const t = countTotals(oc.id), total = S.products.length;
    const a = $('#ctotal'); if (!a) return;
    a.textContent = money(t.sell);
    let s2 = '';
    if (t.buy > 0) s2 = 'بسعر الشراء: ' + money(t.buy) + (t.noBuy ? ' (فيه ' + digits(t.noBuy) + ' صنف من غير سعر شراء)' : ' · المكسب المتوقع: ' + money(t.sell - t.buy));
    if (t.noPrice) s2 += (s2 ? ' · ' : '') + '⚠ ' + digits(t.noPrice) + ' صنف بدون سعر بيع';
    $('#ctotal2').textContent = s2;
    $('#cprog').style.width = (total ? Math.min(100, t.counted / total * 100) : 0) + '%';
    $('#cprogtxt').textContent = 'اتعدّ ' + digits(t.counted) + ' / ' + digits(total);
  },
  patch(oc) {
    const list = $('#clist'); if (!list) return;
    const focused = document.activeElement && list.contains(document.activeElement);
    const ids = this.rows(oc).map(p => p.id).join(',');
    if (ids !== this.shown && !focused && !S.cMissing) { this.renderList(oc); return; }
    const items = S.countItems[oc.id] || {};
    const pm = new Map(S.products.map(p => [p.id, p]));
    list.querySelectorAll('[data-pid]').forEach(row => {
      const pid = row.dataset.pid, it = items[pid], inp = row.querySelector('input'), p = pm.get(pid);
      row.classList.toggle('done', !!it);
      if (inp !== document.activeElement && !(this.pending && this.pending.has(pid))) {
        const v = it ? numVal(it.qty) : '';
        if (inp.value !== v) inp.value = v;
        row.querySelector('.cline').textContent = lineTxt(it ? it.qty : null, p);
      }
    });
    this.patchHead(oc);
  }
};
function lineTxt(q, p) { return q && p && p.sell_price != null ? '= ' + money(q * p.sell_price) : ''; }

async function closeCount(cid) {
  const oc = S.counts.find(c => c.id === cid); if (!oc) return;
  const t = countTotals(cid);
  if (!t.counted) return toast('لسه مفيش ولا صنف اتعدّ', 'bad');
  const body = '<div class="kv"><span>أصناف اتعدّت</span><b>' + digits(t.counted) + ' من ' + digits(S.products.length) + '</b></div>' +
    '<div class="kv"><span>إجمالي بسعر البيع</span><b>' + money(t.sell) + '</b></div>' +
    (t.buy > 0 ? '<div class="kv"><span>إجمالي بسعر الشراء</span><b>' + money(t.buy) + '</b></div>' : '') +
    (t.noPrice ? '<p class="hint warn" style="margin-top:8px">⚠ فيه ' + digits(t.noPrice) + ' صنف اتعدّ من غير سعر بيع، ومش داخلين في الإجمالي.</p>' : '') +
    '<label class="check" style="margin-top:8px"><input type="checkbox" id="applyStock" checked> حدّث "الكمية الموجودة" في الأصناف بالأرقام دي</label>';
  const r = await dialog({ title: 'إنهاء الجرد', body, focus: false, actions: [{ label: 'اقفل الجرد واحفظه', cls: 'pri', value: el => ({ apply: el.querySelector('#applyStock').checked }) }, { label: 'رجوع', value: null }] });
  if (!r) return;
  const now = nowIso(), pm = new Map(S.products.map(p => [p.id, p]));
  const items = t.items.map(it => { const p = pm.get(it.product_id); return p ? Object.assign({}, it, { sell_price: p.sell_price, buy_price: p.buy_price, product_name: p.name, size: p.size || '' }) : it; });
  write('stock_count_items', items);
  if (r.apply) {
    const prods = items.filter(it => pm.get(it.product_id)).map(it => cleanProduct(Object.assign({}, pm.get(it.product_id), { stock: Number(it.qty) || 0, updated_at: now, updated_by: me() })));
    write('products', prods);
  }
  write('stock_counts', Object.assign({}, oc, { status: 'closed', closed_at: now, closed_by: me(), total_sell: round2(t.sell), total_buy: round2(t.buy), items_count: t.counted, missing_price_count: t.noPrice }));
  toast('الجرد اتقفل واتحفظ ✓');
  openCountDetail(cid);
}

async function openCountDetail(cid) {
  const c = S.counts.find(x => x.id === cid); if (!c) return;
  const el = openModal('<div class="sheet-head"><h3>جرد ' + fmtDate(c.closed_at || c.started_at) + '</h3><button class="icon-btn" data-close>✕</button></div><div id="cdbody"><div class="empty">جاري التحميل…</div></div>', { cls: 'sheet full' });
  if (REMOTE && !S.countItems[cid]) { try { await fetchCountItems(cid); persist(); } catch (e) { /* offline */ } }
  const items = Object.values(S.countItems[cid] || {}).map(it => Object.assign({}, it, { line: (Number(it.qty) || 0) * (it.sell_price == null ? 0 : Number(it.sell_price)) })).sort((a, b) => b.line - a.line);
  const closed = S.counts.filter(x => x.status === 'closed').sort(byDesc('closed_at'));
  const prev = closed[closed.findIndex(x => x.id === cid) + 1];
  const byCat = {}; items.forEach(it => { const k = it.category || 'أخرى'; byCat[k] = (byCat[k] || 0) + it.line; });
  const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const maxCat = catRows.length ? catRows[0][1] || 1 : 1;
  const summary = () => 'جرد ' + settings.shopName + ' — ' + fmtDate(c.closed_at || c.started_at) + '\nإجمالي البضاعة بسعر البيع: ' + money(c.total_sell) + (Number(c.total_buy) ? '\nبسعر الشراء: ' + money(c.total_buy) : '') + '\nعدد الأصناف: ' + digits(c.items_count || items.length) +
    (prev ? '\nالجرد اللي قبله (' + fmtDate(prev.closed_at) + '): ' + money(prev.total_sell) : '') + '\n\nحسب القسم:\n' + catRows.map(([k, v]) => '- ' + k + ': ' + money(v)).join('\n');
  const body = el.querySelector('#cdbody'); if (!body) return;
  body.innerHTML = '<div class="pad"><div class="card"><div class="muted sm">إجمالي البضاعة بسعر البيع</div><div class="big-num">' + money(c.total_sell) + '</div>' +
    (Number(c.total_buy) ? '<div class="kv"><span>بسعر الشراء</span><b>' + money(c.total_buy) + '</b></div>' : '') +
    '<div class="kv"><span>عدد الأصناف</span><b>' + digits(c.items_count || items.length) + '</b></div>' +
    '<div class="kv"><span>بدأ</span><b>' + fmtDT(c.started_at) + ' · ' + esc(c.created_by || '') + '</b></div>' +
    (c.closed_at ? '<div class="kv"><span>اتقفل</span><b>' + fmtDT(c.closed_at) + ' · ' + esc(c.closed_by || '') + '</b></div>' : '') +
    (prev ? '<div class="kv"><span>مقارنة باللي قبله</span><b class="' + (c.total_sell - prev.total_sell >= 0 ? 'diff-up' : 'diff-down') + '">' + (c.total_sell - prev.total_sell >= 0 ? '▲ ' : '▼ ') + money(Math.abs(c.total_sell - prev.total_sell)) + '</b></div>' : '') +
    (c.missing_price_count ? '<p class="hint warn">⚠ ' + digits(c.missing_price_count) + ' صنف كانوا من غير سعر بيع.</p>' : '') + '</div>' +
    '<div class="row-btns" style="margin-top:10px"><button class="btn" data-x="wa">واتساب</button><button class="btn" data-x="copy">نسخ</button><button class="btn" data-x="csv">Excel</button></div></div>' +
    '<div class="sec-title">حسب القسم</div><div class="pad" style="padding-top:0"><div class="card">' + catRows.map(([k, v]) => '<div class="bar-row"><span>' + esc(k) + '</span><b>' + money(v) + '</b><div class="bar"><i style="width:' + (v / maxCat * 100) + '%"></i></div></div>').join('') + '</div></div>' +
    '<div class="sec-title">الأصناف <span class="n">' + digits(items.length) + '</span></div><div class="pad" style="padding-top:0"><div class="card">' +
    (items.length ? items.map(it => '<div class="kv"><span>' + esc(it.product_name) + ' <span class="psize">' + esc(it.size || '') + '</span><br><span class="muted sm">' + fmtNum(it.qty) + ' × ' + fmtNum(it.sell_price) + '</span></span><b>' + money(it.line) + '</b></div>').join('') : '<p class="muted">التفاصيل مش متاحة دلوقتي (محتاج إنترنت).</p>') +
    '</div></div><div class="pad"><button class="btn bad-o wide" data-x="del">حذف الجرد ده</button></div>';
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'wa') shareWhatsApp(summary());
    else if (x === 'copy') copyText(summary());
    else if (x === 'csv') downloadFile('jard-' + ymd(new Date(c.closed_at || c.started_at)) + '.csv', csv([['الصنف', 'الحجم', 'القسم', 'العدد', 'سعر البيع', 'الإجمالي']].concat(items.map(it => [it.product_name, it.size, it.category, it.qty, it.sell_price, round2(it.line)])).concat([[], ['الإجمالي', '', '', '', '', c.total_sell]])), 'text/csv;charset=utf-8');
    else if (x === 'del') { if (await confirmDlg('حذف الجرد؟', 'الجرد ده هيتمسح من السجل.', 'احذف', true)) { del('stock_counts', { id: cid }); closeModal(); toast('اتمسح'); } }
  });
}

/* ---------- Quick bill ---------- */
function saveBill() { LS.set('bill', S.bill); }
const billTotal = () => round2(S.bill.items.reduce((a, it) => a + (Number(it.price) || 0) * (Number(it.qty) || 0), 0));
function addToBill(p, qty) {
  const ex = S.bill.items.find(it => it.pid === p.id && p.unit !== 'كيلو');
  if (ex) ex.qty = round2(Number(ex.qty) + (qty || 1));
  else S.bill.items.push({ key: uuid(), pid: p.id, name: p.name, size: p.size || '', unit: p.unit, price: p.sell_price || 0, qty: qty || 1 });
  saveBill(); BillView.update();
}
function weighDialog(p) {
  dialog({
    title: p.name, body: '<p class="muted sm">السعر: ' + money(p.sell_price) + ' للكيلو</p>' +
      '<div class="quick" id="wq">' + [['ربع', .25], ['نص', .5], ['تلت ارباع', .75], ['كيلو', 1]].map(x => '<button type="button" data-w="' + x[1] + '">' + x[0] + '</button>').join('') + '</div>' +
      '<div class="row2"><label class="fld"><span>الوزن (كيلو)</span><input id="ww" inputmode="decimal" placeholder="0.5"></label><label class="fld"><span>أو بمبلغ (جنيه)</span><input id="wm" inputmode="decimal" placeholder="50"></label></div><div class="hint ok" id="wh"></div>',
    onMount(el) {
      const ww = el.querySelector('#ww'), wm = el.querySelector('#wm'), wh = el.querySelector('#wh');
      const show = () => { const w = parseNum(ww.value); wh.textContent = w ? fmtNum(w) + ' كيلو = ' + money(w * p.sell_price) : ''; };
      ww.addEventListener('input', () => { wm.value = ''; show(); });
      wm.addEventListener('input', () => { const m = parseNum(wm.value); ww.value = m && p.sell_price ? round2(m / p.sell_price * 1000) / 1000 : ''; show(); });
      el.querySelector('#wq').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b) { ww.value = b.dataset.w; wm.value = ''; show(); } });
    },
    actions: [{ label: 'ضيف للفاتورة', cls: 'pri', value: el => { const w = parseNum(el.querySelector('#ww').value); if (!w) { toast('اكتب الوزن أو المبلغ', 'bad'); return false; } return w; } }, { label: 'رجوع', value: null }]
  }).then(w => { if (w) addToBill(p, w); });
}
const BillView = {
  mount(el) {
    el.innerHTML = '<div class="sticky-tools"><div class="search"><span class="ic">' + ICON.search + '</span><input id="bq" type="search" placeholder="ضيف صنف للفاتورة…" autocomplete="off"><button class="x" id="bqx" hidden>✕</button></div><div id="bres" class="bres"></div></div>' +
      '<div id="bitems" class="list"></div><div class="bill-tools"><button class="btn" id="bmanual">+ مبلغ يدوي</button><button class="btn" id="bclear">فاتورة جديدة</button></div>' +
      '<div class="card bill-total" id="btot"></div><p class="muted sm center" id="btoday" style="margin:12px 16px"></p>';
    const q = $('#bq');
    q.addEventListener('input', () => { $('#bqx').hidden = !q.value; this.renderResults(q.value); });
    $('#bqx').onclick = () => { q.value = ''; $('#bqx').hidden = true; this.renderResults(''); q.focus(); };
    $('#bres').addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const p = S.products.find(x => x.id === b.dataset.id); if (!p) return;
      if (p.sell_price == null) { toast('الصنف ده من غير سعر — حط سعره الأول', 'bad'); return; }
      q.value = ''; $('#bqx').hidden = true; this.renderResults('');
      if (p.unit === 'كيلو') weighDialog(p); else { addToBill(p, 1); toast('+ ' + pLabel(p)); }
    });
    $('#bitems').addEventListener('click', e => {
      const row = e.target.closest('[data-key]'); if (!row) return;
      const it = S.bill.items.find(x => x.key === row.dataset.key); if (!it) return;
      if (e.target.closest('.qb')) { it.qty = Math.max(0, round2(Number(it.qty) + Number(e.target.closest('.qb').dataset.d) * (it.unit === 'كيلو' ? .25 : 1))); if (!it.qty) S.bill.items = S.bill.items.filter(x => x !== it); saveBill(); this.update(); }
      else if (e.target.closest('.rm')) { S.bill.items = S.bill.items.filter(x => x !== it); saveBill(); this.update(); }
      else if (e.target.closest('.price-btn')) {
        dialog({ title: 'تغيير السعر في الفاتورة دي', body: '<label class="fld"><span>' + esc(it.name) + '</span><input id="np" inputmode="decimal" value="' + esc(numVal(it.price)) + '"></label>', actions: [{ label: 'تمام', cls: 'pri', value: el => parseNum(el.querySelector('#np').value) }, { label: 'رجوع', value: null }] })
          .then(v => { if (v != null) { it.price = v; saveBill(); this.update(); } });
      }
    });
    $('#bitems').addEventListener('input', e => {
      const inp = e.target.closest('.qty input'); if (!inp) return;
      const it = S.bill.items.find(x => x.key === inp.closest('[data-key]').dataset.key); if (!it) return;
      it.qty = parseNum(inp.value) || 0; saveBill(); this.renderTotal();
      inp.closest('[data-key]').querySelector('.line').textContent = money(it.qty * it.price);
    });
    $('#bmanual').onclick = () => dialog({
      title: 'مبلغ يدوي', body: '<label class="fld"><span>المبلغ (جنيه)</span><input id="ma" inputmode="decimal"></label><label class="fld"><span>الوصف (اختياري)</span><input id="mn" placeholder="مثلا: عيش"></label>',
      actions: [{ label: 'ضيف', cls: 'pri', value: el => { const a = parseNum(el.querySelector('#ma').value); if (!a) { toast('اكتب المبلغ', 'bad'); return false; } return { a, n: el.querySelector('#mn').value.trim() }; } }, { label: 'رجوع', value: null }]
    }).then(v => { if (v) { S.bill.items.push({ key: uuid(), pid: null, name: v.n || 'مبلغ يدوي', size: '', unit: 'قطعة', price: v.a, qty: 1 }); saveBill(); this.update(); } });
    $('#bclear').onclick = async () => { if (!S.bill.items.length || await confirmDlg('فاتورة جديدة؟', 'الفاتورة الحالية هتتمسح من غير ما تتحفظ.', 'امسحها')) { S.bill = { items: [], paid: '' }; saveBill(); this.update(); } };
    $('#btot').addEventListener('input', e => { if (e.target.id === 'bpaid') { S.bill.paid = e.target.value; saveBill(); this.renderChange(); } });
    $('#btot').addEventListener('click', e => { if (e.target.closest('#bsave')) this.save(); });
    this.update();
  },
  update() { this.renderItems(); this.renderTotal(); this.renderToday(); },
  renderResults(qv) {
    const el = $('#bres'); if (!el) return;
    if (!qv.trim()) { el.innerHTML = ''; return; }
    const list = searchProducts(S.products, qv).slice(0, 8);
    el.innerHTML = list.length ? list.map(p => '<button data-id="' + esc(p.id) + '"><span><b style="font-weight:700">' + esc(p.name) + '</b> <span class="psize">' + esc(p.size || '') + '</span></span><b>' + (p.sell_price == null ? '<span class="noprice">بدون سعر</span>' : money(p.sell_price)) + '</b></button>').join('') : '<div class="muted sm" style="padding:6px">مفيش نتايج — استخدم "مبلغ يدوي"</div>';
  },
  renderItems() {
    const el = $('#bitems'); if (!el) return;
    el.innerHTML = S.bill.items.length ? S.bill.items.map(it =>
      '<div class="bitem" data-key="' + esc(it.key) + '"><div class="btop"><div class="pname">' + esc(it.name) + (it.size ? ' <span class="psize">' + esc(it.size) + '</span>' : '') + '</div>' +
      '<div class="line">' + money(it.qty * it.price) + '</div><button class="rm" aria-label="شيل">✕</button></div>' +
      '<div class="bbot"><button class="price-btn">' + money(it.price) + (it.unit === 'كيلو' ? ' للكيلو' : '') + ' ✎</button>' +
      '<div class="qty"><button class="qb" data-d="1">+</button><input inputmode="decimal" value="' + esc(numVal(it.qty)) + '" aria-label="الكمية"><button class="qb" data-d="-1">−</button></div></div></div>').join('')
      : '<div class="empty"><b>الفاتورة فاضية</b>دوّر على الصنف فوق ودوس عليه علشان يتضاف.</div>';
  },
  renderTotal() {
    const el = $('#btot'); if (!el) return;
    const t = billTotal();
    if (!el.querySelector('#bpaid')) {
      el.innerHTML = '<div class="bt-row"><span>الإجمالي</span><span class="bt-total" id="bt"></span></div>' +
        '<div class="bt-row"><span>الزبون دفع</span><input id="bpaid" inputmode="decimal" placeholder="—" value="' + esc(S.bill.paid || '') + '"></div>' +
        '<div class="bt-row"><span>الباقي له</span><span class="change" id="bchange">—</span></div>' +
        '<button class="btn pri wide" id="bsave" style="margin-top:10px">حفظ البيع ✓</button>';
    }
    if (document.activeElement !== el.querySelector('#bpaid')) el.querySelector('#bpaid').value = S.bill.paid || '';
    el.querySelector('#bt').textContent = money(t);
    el.querySelector('#bsave').disabled = !S.bill.items.length;
    this.renderChange();
  },
  renderChange() {
    const c = $('#bchange'); if (!c) return;
    const paid = parseNum(S.bill.paid), t = billTotal();
    if (paid == null || !t) { c.textContent = '—'; c.style.color = ''; return; }
    const ch = round2(paid - t);
    c.textContent = ch >= 0 ? money(ch) : 'ناقص ' + money(-ch);
    c.style.color = ch >= 0 ? 'var(--pri)' : 'var(--bad)';
  },
  renderToday() {
    const el = $('#btoday'); if (!el) return;
    const s = salesOn(today());
    el.innerHTML = 'مبيعات النهارده: <b>' + money(s.reduce((a, x) => a + Number(x.total || 0), 0)) + '</b> (' + digits(s.length) + ' فاتورة) · <a href="#" id="bsales" style="color:var(--pri)">التفاصيل</a>';
    $('#bsales').onclick = e => { e.preventDefault(); openSub('sales'); };
  },
  save() {
    if (!S.bill.items.length) return;
    const t = billTotal();
    write('sales', { id: uuid(), created_at: nowIso(), created_by: me(), total: t, paid: parseNum(S.bill.paid), items: S.bill.items.map(it => ({ pid: it.pid, name: it.name, size: it.size, unit: it.unit, price: it.price, qty: it.qty })) });
    adjustStock(S.bill.items, -1);
    S.bill = { items: [], paid: '' }; saveBill(); this.update();
    toast('اتحفظ البيع: ' + money(t) + ' ✓');
  }
};

// Sales subtract from stock (and a deleted bill puts it back) — only for products whose stock is tracked.
function adjustStock(items, sign) {
  const dec = {};
  (items || []).forEach(it => { if (it.pid) dec[it.pid] = (dec[it.pid] || 0) + (Number(it.qty) || 0); });
  const t = nowIso(), rows = [];
  for (const id in dec) {
    const p = S.products.find(x => x.id === id);
    if (!p || p.stock == null) continue;
    rows.push(cleanProduct(Object.assign({}, p, { stock: Math.max(0, round2(Number(p.stock) + sign * dec[id])), updated_at: t, updated_by: me() })));
  }
  if (rows.length) write('products', rows);
}

/* ---------- More ---------- */
const MENU = [
  { id: 'sales', icon: ICON.chart, t: 'المبيعات', s: 'النهارده، الأسبوع، الشهر، والأكتر بيعًا' },
  { id: 'restock', icon: ICON.cart, t: 'النواقص', s: 'الحاجات اللي محتاجين نجيبها — وابعتها واتساب' },
  { id: 'prices', icon: ICON.tag, t: 'سجل تغيير الأسعار', s: 'مين غيّر سعر إيه وإمتى' },
  { id: 'cats', icon: ICON.folder, t: 'الأقسام', s: 'تغيير اسم قسم أو دمج قسمين' },
  { id: 'pdf', icon: ICON.tag, t: 'قائمة الأسعار PDF', s: 'كل الأصناف بأسعارها في ملف PDF مرتّب للطباعة أو الواتساب' },
  { id: 'data', icon: ICON.save, t: 'استيراد وتصدير', s: 'أصناف الدفتر، Excel، PDF، نسخة احتياطية' },
  { id: 'settings', icon: ICON.gear, t: 'الإعدادات', s: 'اسمك، تنبيه الصلاحية، حجم الخط' },
  { id: 'help', icon: ICON.help, t: 'طريقة الاستخدام', s: 'شرح سريع لكل حاجة' }
];
const MoreView = {
  mount(el) {
    this.el = el;
    if (!S.sub) {
      el.innerHTML = '<div class="menu">' + MENU.map(m => '<button data-sub="' + m.id + '"><span class="mi">' + m.icon + '</span><span><b>' + m.t + '</b><span>' + m.s + '</span></span></button>').join('') + '</div><p class="muted sm center">الإصدار ' + VERSION + (settings.userName ? ' · مسجّل باسم ' + esc(settings.userName) : '') + '</p>';
      el.onclick = e => { const b = e.target.closest('[data-sub]'); if (!b) return; if (b.dataset.sub === 'pdf') exportPriceList(); else openSub(b.dataset.sub); };
      return;
    }
    const m = MENU.find(x => x.id === S.sub);
    el.innerHTML = '<div class="subhead"><button class="back" id="sback" aria-label="رجوع">' + ICON.back + '</button><h2>' + (m ? m.t : '') + '</h2></div><div id="subbody"></div>';
    $('#sback').onclick = () => { S.sub = null; popEntry(); mountView(); };
    SUBS[S.sub].mount($('#subbody'));
  },
  update() { if (S.sub && SUBS[S.sub].update) SUBS[S.sub].update(); }
};

const SUBS = {};
SUBS.sales = {
  mount(el) {
    this.el = el;
    el.innerHTML = '<div class="seg" id="sseg">' + [['today', 'النهارده'], ['yesterday', 'امبارح'], ['week', 'آخر ٧ أيام'], ['month', 'الشهر ده']].map(x => '<button data-p="' + x[0] + '">' + x[1] + '</button>').join('') + '</div><div id="sbody"></div>';
    $('#sseg').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { S.salesPeriod = b.dataset.p; this.update(); } };
    $('#sbody').addEventListener('click', async e => {
      const b = e.target.closest('[data-del]'); if (!b) return;
      const sale = S.sales.find(x => x.id === b.dataset.del);
      if (await confirmDlg('حذف الفاتورة؟', 'الفاتورة دي هتتمسح من المبيعات، والكميات هترجع للمخزون.', 'احذف', true)) { if (sale) adjustStock(sale.items, 1); del('sales', { id: b.dataset.del }); toast('اتمسحت'); }
    });
    this.update();
  },
  update() {
    document.querySelectorAll('#sseg [data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === S.salesPeriod));
    const now = new Date(), t0 = parseYmd(today());
    let from = t0, to = null;
    if (S.salesPeriod === 'yesterday') { from = new Date(t0); from.setDate(from.getDate() - 1); to = t0; }
    else if (S.salesPeriod === 'week') { from = new Date(t0); from.setDate(from.getDate() - 6); }
    else if (S.salesPeriod === 'month') from = new Date(now.getFullYear(), now.getMonth(), 1);
    const list = S.sales.filter(s => { const d = new Date(s.created_at); return d >= from && (!to || d < to); });
    const total = list.reduce((a, s) => a + Number(s.total || 0), 0);
    const byP = {}; list.forEach(s => { const k = s.created_by || '—'; byP[k] = (byP[k] || 0) + Number(s.total || 0); });
    const top = {}; list.forEach(s => (s.items || []).forEach(it => { const k = it.name + (it.size ? ' ' + it.size : ''); const o = top[k] || (top[k] = { q: 0, v: 0 }); o.q += Number(it.qty) || 0; o.v += (Number(it.qty) || 0) * (Number(it.price) || 0); }));
    const topRows = Object.entries(top).sort((a, b) => b[1].v - a[1].v).slice(0, 10);
    const maxTop = topRows.length ? topRows[0][1].v || 1 : 1;
    const dayDiff = S.salesPeriod === 'week' || S.salesPeriod === 'month';
    let days = {}; if (dayDiff) list.forEach(s => { const k = ymd(new Date(s.created_at)); days[k] = (days[k] || 0) + Number(s.total || 0); });
    const dayRows = Object.entries(days).sort((a, b) => b[0].localeCompare(a[0]));
    const maxDay = dayRows.reduce((a, x) => Math.max(a, x[1]), 1);
    $('#sbody').innerHTML = '<div class="pad"><div class="card"><div class="muted sm">إجمالي المبيعات</div><div class="big-num">' + money(total) + '</div>' +
      '<div class="kv"><span>عدد الفواتير</span><b>' + digits(list.length) + '</b></div>' +
      (list.length ? '<div class="kv"><span>متوسط الفاتورة</span><b>' + money(total / list.length) + '</b></div>' : '') +
      Object.entries(byP).map(([k, v]) => '<div class="kv"><span>' + esc(k) + '</span><b>' + money(v) + '</b></div>').join('') + '</div></div>' +
      (dayRows.length > 1 ? '<div class="sec-title">كل يوم</div><div class="pad" style="padding-top:0"><div class="card">' + dayRows.map(([k, v]) => '<div class="bar-row"><span>' + fmtDate(k) + '</span><b>' + money(v) + '</b><div class="bar"><i style="width:' + (v / maxDay * 100) + '%"></i></div></div>').join('') + '</div></div>' : '') +
      (topRows.length ? '<div class="sec-title">الأكتر بيعًا</div><div class="pad" style="padding-top:0"><div class="card">' + topRows.map(([k, o]) => '<div class="bar-row"><span>' + esc(k) + ' <span class="muted">× ' + fmtNum(o.q) + '</span></span><b>' + money(o.v) + '</b><div class="bar"><i style="width:' + (o.v / maxTop * 100) + '%"></i></div></div>').join('') + '</div></div>' : '') +
      '<div class="sec-title">الفواتير <span class="n">' + digits(list.length) + '</span></div><div class="list">' +
      (list.length ? list.slice(0, 200).map(s => '<details class="bill"><summary><div class="pmain"><b>' + money(s.total) + '</b><div class="psub">' + (dayDiff || S.salesPeriod === 'yesterday' ? fmtDT(s.created_at) : fmtTime(s.created_at)) + ' · ' + esc(s.created_by || '') + ' · ' + digits((s.items || []).length) + ' صنف</div></div><span class="muted">▾</span></summary><div class="items">' +
        (s.items || []).map(it => '<div class="kv"><span>' + esc(it.name) + ' ' + esc(it.size || '') + ' <span class="muted">× ' + fmtNum(it.qty) + '</span></span><b>' + money(it.qty * it.price) + '</b></div>').join('') +
        (s.paid != null ? '<div class="kv muted"><span>دفع</span><span>' + money(s.paid) + '</span></div>' : '') +
        '<button class="btn bad-o sm" data-del="' + esc(s.id) + '" style="margin-top:8px">حذف الفاتورة</button></div></details>').join('') : '<div class="empty">مفيش مبيعات متسجلة في الفترة دي.<br><span class="sm">المبيعات بتتسجل من شاشة "الفاتورة".</span></div>') + '</div>';
  }
};

SUBS.restock = {
  mount(el) {
    el.innerHTML = '<div class="pad" style="padding-bottom:0"><div class="search"><span class="ic">' + ICON.search + '</span><input id="rq" type="search" placeholder="ضيف صنف للنواقص…" autocomplete="off"></div><div id="rres" class="bres"></div></div><div id="rlist"></div>' +
      '<div class="pad"><div class="row-btns"><button class="btn pri" id="rwa">ابعت القائمة واتساب</button><button class="btn" id="rcopy">نسخ</button></div></div>';
    const q = $('#rq');
    q.addEventListener('input', () => this.results(q.value));
    $('#rres').addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return; const p = S.products.find(x => x.id === b.dataset.id); if (!p) return;
      saveProduct(Object.assign({}, p, { needs_restock: true }), p); q.value = ''; this.results(''); toast('اتضاف للنواقص ✓');
    });
    $('#rlist').addEventListener('click', e => {
      const b = e.target.closest('[data-done]'); if (!b) return; const p = S.products.find(x => x.id === b.dataset.done); if (!p) return;
      stockInDialog(p, { title: 'اتجاب ✓', ok: 'حفظ', optional: true });
    });
    $('#rwa').onclick = () => { const t = this.text(); if (!t) return toast('القائمة فاضية'); shareWhatsApp(t); };
    $('#rcopy').onclick = () => { const t = this.text(); if (!t) return toast('القائمة فاضية'); copyText(t); };
    this.update();
  },
  list() { return S.products.filter(isLow).sort((a, b) => (a.category || '').localeCompare(b.category || '', 'ar') || byName(a, b)); },
  text() { const l = this.list(); return l.length ? '🛒 نواقص ' + settings.shopName + ' (' + fmtDate(today()) + '):\n' + l.map(p => '- ' + pLabel(p)).join('\n') : ''; },
  results(qv) {
    const el = $('#rres'); if (!el) return;
    el.innerHTML = qv.trim() ? searchProducts(S.products.filter(p => !isLow(p)), qv).slice(0, 6).map(p => '<button data-id="' + esc(p.id) + '"><span>' + esc(pLabel(p)) + '</span><b>+</b></button>').join('') : '';
  },
  update() {
    const el = $('#rlist'); if (!el) return;
    const l = this.list();
    el.innerHTML = l.length ? '<div class="sec-title">محتاجين نجيب <span class="n">' + digits(l.length) + '</span></div>' + l.map(p =>
      '<div class="erow"><div class="pmain"><div class="pname">' + esc(p.name) + (p.size ? ' <span class="psize">' + esc(p.size) + '</span>' : '') + '</div><div class="psub">' + esc(p.category || '') +
      (p.stock != null ? ' · الموجود: ' + fmtNum(p.stock) : '') + '</div></div><div class="acts"><button class="btn sm pri" data-done="' + esc(p.id) + '">اتجاب ✓</button></div></div>').join('')
      : '<div class="empty"><b>مفيش نواقص ✓</b>دوّر على صنف فوق علشان تضيفه، أو علّم "ناقص" من صفحة الصنف.</div>';
  }
};

SUBS.prices = {
  async mount(el) {
    this.el = el; this.update();
    if (REMOTE) { try { await fetchPriceHistory(); persist(); this.update(); } catch (e) {} }
  },
  update() {
    const rows = S.priceHistory.slice(0, 300);
    this.el.innerHTML = '<div class="pad"><div class="card">' + (rows.length ? rows.map(h => '<div class="kv"><span><b>' + esc(h.product_name) + '</b><br><span class="muted sm">' + esc(h.changed_by || '') + ' · ' + fmtDT(h.changed_at) + '</span></span><b style="white-space:nowrap">' + fmtNum(h.old_price) + ' ← ' + fmtNum(h.new_price) + '</b></div>').join('') : '<p class="muted">مفيش تغييرات في الأسعار لسه.</p>') + '</div></div>';
  }
};

SUBS.cats = {
  mount(el) {
    this.el = el;
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-cat]'); if (!b) return; const old = b.dataset.cat;
      dialog({ title: 'تغيير اسم القسم', body: '<p class="muted sm">لو كتبت اسم قسم موجود، القسمين هيتدمجوا.</p><label class="fld"><span>الاسم الجديد</span><input id="cn" value="' + esc(old) + '"></label>', actions: [{ label: 'حفظ', cls: 'pri', value: el2 => el2.querySelector('#cn').value.trim() || false }, { label: 'رجوع', value: null }] })
        .then(nv => {
          if (!nv || nv === old) return;
          const t = nowIso(), rows = S.products.filter(p => (p.category || 'أخرى') === old).map(p => cleanProduct(Object.assign({}, p, { category: nv, updated_at: t, updated_by: me() })));
          write('products', rows); toast('اتغيّر ✓');
        });
    });
    this.update();
  },
  update() {
    const cnt = {}; S.products.forEach(p => { const k = p.category || 'أخرى'; cnt[k] = (cnt[k] || 0) + 1; });
    this.el.innerHTML = '<p class="muted sm" style="margin:6px 16px">دوس على القسم علشان تغيّر اسمه. علشان تنقل صنف لقسم تاني، افتح الصنف وغيّر القسم.</p><div class="list">' +
      allCategories().map(c => '<button class="prow" data-cat="' + esc(c) + '"><div class="pmain"><div class="pname">' + esc(c) + '</div></div><span class="muted">' + digits(cnt[c] || 0) + ' صنف ✎</span></button>').join('') + '</div>';
  }
};

SUBS.data = {
  mount(el) {
    this.el = el;
    el.addEventListener('click', async e => {
      const b = e.target.closest('[data-d]'); if (!b) return; const a = b.dataset.d;
      if (a === 'seed') importSeed();
      else if (a === 'csv') downloadFile('asnaf-' + today() + '.csv', csv([['الاسم', 'الحجم', 'القسم', 'الوحدة', 'سعر البيع', 'سعر الشراء', 'الكمية الموجودة', 'تاريخ الصلاحية', 'ناقص', 'ملاحظات']].concat(S.products.slice().sort((x, y) => (x.category || '').localeCompare(y.category || '', 'ar') || byName(x, y)).map(p => [p.name, p.size, p.category, p.unit, p.sell_price, p.buy_price, p.stock, p.expiry_date, p.needs_restock ? 'نعم' : '', p.notes]))), 'text/csv;charset=utf-8');
      else if (a === 'pdf') exportPriceList();
      else if (a === 'json') downloadFile('backup-' + today() + '.json', JSON.stringify({ app: 'market', version: VERSION, exported_at: nowIso(), products: S.products, stock_counts: S.counts, sales: S.sales }, null, 1), 'application/json');
      else if (a === 'restore') $('#rfile').click();
      else if (a === 'cache') { if (await confirmDlg('مسح البيانات من الموبايل ده؟', REMOTE ? 'البيانات اللي على السيرفر مش هتتمسح، هتتحمل تاني من الأول.' : 'في الوضع التجريبي ده هيمسح كل الأصناف والجرد والمبيعات من الجهاز.', 'امسح', true)) { ['products', 'counts', 'countItems', 'sales', 'priceHistory', 'seeded'].forEach(k => LS.del(k)); location.reload(); } }
    });
    el.addEventListener('change', async e => {
      if (e.target.id !== 'rfile' || !e.target.files[0]) return;
      try {
        const data = JSON.parse(await e.target.files[0].text());
        const prods = (data.products || []).filter(p => p && p.id && p.name);
        if (!prods.length) throw new Error('الملف مفيهوش أصناف');
        if (!(await confirmDlg('استرجاع الأصناف؟', 'هيتم استرجاع ' + digits(prods.length) + ' صنف من النسخة دي. الأصناف الموجودة بنفس الرقم هتتستبدل.', 'استرجع'))) return;
        write('products', prods.map(cleanProduct)); toast('اتسترجع ' + digits(prods.length) + ' صنف ✓');
      } catch (err) { toast('الملف مش سليم: ' + err.message, 'bad'); }
      e.target.value = '';
    });
    this.update();
  },
  update() {
    const rem = seedRemaining().length;
    this.el.innerHTML = '<div class="menu">' +
      '<button data-d="seed"' + (rem ? '' : ' disabled style="opacity:.6"') + '><span class="mi">' + ICON.box + '</span><span><b>إضافة أصناف الدفتر</b><span>' + (rem ? digits(rem) + ' صنف من الدفتر لسه متضافوش' : 'كل أصناف الدفتر متضافة ✓') + '</span></span></button>' +
      '<button data-d="csv"><span class="mi">' + ICON.save + '</span><span><b>تصدير الأصناف (Excel)</b><span>ملف CSV بيفتح على Excel أو Google Sheets</span></span></button>' +
      '<button data-d="pdf"><span class="mi">' + ICON.tag + '</span><span><b>قائمة الأسعار (PDF)</b><span>اسم الصنف وسعره بس، جدولين في كل صفحة</span></span></button>' +
      '<button data-d="json"><span class="mi">' + ICON.save + '</span><span><b>نسخة احتياطية كاملة</b><span>الأصناف والجرد والمبيعات في ملف واحد</span></span></button>' +
      '<button data-d="restore"><span class="mi">' + ICON.folder + '</span><span><b>استرجاع الأصناف من نسخة احتياطية</b><span>اختار ملف backup</span></span></button>' +
      '<button data-d="cache"><span class="mi">' + ICON.gear + '</span><span><b>مسح البيانات من الموبايل ده</b><span>' + (REMOTE ? 'لو فيه مشكلة في التحميل' : 'يبدأ من الأول') + '</span></span></button>' +
      '</div><input type="file" id="rfile" accept=".json,application/json" hidden>';
  }
};

SUBS.settings = {
  mount(el) {
    el.innerHTML = '<form class="form" id="sf">' +
      '<label class="fld"><span>اسمك (بيظهر على التعديلات والمبيعات)</span><input name="userName" value="' + esc(settings.userName) + '"></label>' +
      '<label class="fld"><span>اسم المحل</span><input name="shopName" value="' + esc(settings.shopName) + '"></label>' +
      '<div class="row2"><label class="fld"><span>تنبيه أحمر قبل (يوم)</span><input name="dangerDays" inputmode="numeric" value="' + settings.dangerDays + '"></label>' +
      '<label class="fld"><span>تنبيه أصفر قبل (يوم)</span><input name="warnDays" inputmode="numeric" value="' + settings.warnDays + '"></label></div>' +
      '<label class="check"><input type="checkbox" name="arabicDigits" ' + (settings.arabicDigits ? 'checked' : '') + '> اعرض الأرقام عربي (١٢٣)</label>' +
      '<label class="check"><input type="checkbox" name="bigText" ' + (settings.bigText ? 'checked' : '') + '> خط كبير</label>' +
      '<button class="btn pri wide" type="submit">حفظ</button>' +
      (REMOTE ? '<div class="card" style="margin-top:8px"><div class="kv"><span>الحساب</span><b style="direction:ltr">' + esc((S.session && S.session.user && S.session.user.email) || '—') + '</b></div><div class="kv"><span>تعديلات مستنية</span><b>' + digits(S.outbox.length) + '</b></div></div><button type="button" class="btn bad-o wide" id="slogout">تسجيل الخروج</button>' : '') +
      '</form>';
    const f = $('#sf');
    f.addEventListener('submit', e => {
      e.preventDefault();
      settings.userName = f.userName.value.trim() || settings.userName;
      settings.shopName = f.shopName.value.trim() || DEFAULTS.shopName;
      settings.dangerDays = Math.max(0, parseNum(f.dangerDays.value) == null ? 7 : Math.round(parseNum(f.dangerDays.value)));
      settings.warnDays = Math.max(settings.dangerDays, parseNum(f.warnDays.value) == null ? 30 : Math.round(parseNum(f.warnDays.value)));
      settings.arabicDigits = f.arabicDigits.checked; settings.bigText = f.bigText.checked;
      saveSettings(); updateNav(); toast('اتحفظ ✓');
    });
    const lo = $('#slogout');
    if (lo) lo.onclick = async () => {
      if (S.outbox.length && !(await confirmDlg('فيه تعديلات لسه متبعتتش', 'لو خرجت دلوقتي ممكن تضيع. استنى النت يرجع الأول.', 'اخرج برضه', true))) return;
      if (await confirmDlg('تسجيل الخروج؟', 'هتحتاج الإيميل والباسورد علشان تدخل تاني.', 'اخرج', true)) { await sb.auth.signOut(); }
    };
  }
};

SUBS.help = {
  mount(el) {
    el.innerHTML = '<div class="pad help"><div class="card">' +
      '<h4>🔎 الأصناف</h4><p>اكتب أي جزء من اسم الصنف وهيطلعلك على طول، حتى لو كتبت "جبنه" أو "جبنة". دوس على الصنف علشان تغيّر سعره أو أي حاجة فيه. كل حجم صنف لوحده (رودس ٢٥٠ و رودس ٥٠٠).</p>' +
      '<h4>📦 الكميات</h4><p>لما بضاعة جديدة توصل، افتح الصنف ودوس «إضافة كمية» واكتب العدد اللي وصل (وتاريخ الصلاحية الجديد لو حابب). الكمية بتقل لوحدها مع كل فاتورة بتتحفظ، والجرد بيظبطها بالعدد الحقيقي.</p>' +
      '<h4>⏰ الصلاحية</h4><p>حط تاريخ الصلاحية لكل صنف. التطبيق بيعلّم باللون الأحمر اللي فاضل عليه أسبوع، والأصفر اللي فاضل عليه شهر. لما الصنف يخلص وتجيبوا جديد، دوس "تاريخ جديد". لو خلص ومش هتجيبوه دلوقتي، دوس "خلص".</p>' +
      '<h4>📋 الجرد</h4><p>دوس "ابدأ جرد جديد"، واكتب عدد كل صنف. الإجمالي بيتحسب لوحده. ممكن كل واحد فيكم يمسك قسم ويجرد من موبايله في نفس الوقت، والأرقام بتتجمع. في الآخر دوس "إنهاء الجرد".</p>' +
      '<h4>🧾 الفاتورة</h4><p>دوّر على الصنف ودوس عليه يتضاف. الحاجات اللي بالكيلو بتسألك على الوزن أو المبلغ. اكتب الزبون دفع كام وهيقولك الباقي. دوس "حفظ البيع" علشان تتسجل في المبيعات.</p>' +
      '<h4>🛒 النواقص</h4><p>علّم "ناقص" على أي صنف خلص، وابعت القائمة واتساب للي هيشتري.</p>' +
      '<h4>📶 النت</h4><p>لو النت فصل كمّل عادي، التعديلات بتتحفظ وبتتبعت أول ما يرجع. النقطة اللي فوق في الشمال بتوضح الحالة.</p>' +
      '</div></div>';
  }
};

const VIEWS = { products: ProductsView, expiry: ExpiryView, count: CountView, bill: BillView, more: MoreView };

/* ---------------- login / name screens ---------------- */
function renderLogin(err) {
  $('#app').innerHTML = '<div class="auth"><img class="logo" src="icon-192.png" alt=""><h2>' + esc(settings.shopName) + '</h2><p>سجّل دخول بحساب المحل</p>' +
    '<form class="form" id="lf"><label class="fld"><span>الإيميل</span><input name="email" type="email" inputmode="email" autocomplete="username" dir="ltr" required></label>' +
    '<label class="fld"><span>الباسورد</span><input name="password" type="password" autocomplete="current-password" dir="ltr" required></label>' +
    '<div class="hint bad" id="lerr">' + esc(err || '') + '</div><button class="btn pri wide" type="submit">دخول</button></form></div>';
  $('#lf').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'جاري الدخول…';
    const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    if (error) {
      btn.disabled = false; btn.textContent = 'دخول';
      $('#lerr').textContent = /invalid/i.test(error.message) ? 'الإيميل أو الباسورد غلط' : isNetErr(error) ? 'مفيش إنترنت' : error.message;
      return;
    }
    S.session = data.session; ensureName();
  });
}
function ensureName() {
  if (settings.userName) return startApp();
  const names = [...new Set(PRESET_NAMES.concat(S.products.map(p => p.updated_by), S.sales.map(s => s.created_by)).filter(n => n && n !== 'مجهول' && n !== 'الدفتر'))].slice(0, 6);
  $('#app').innerHTML = '<div class="auth"><img class="logo" src="icon-192.png" alt=""><h2>أهلاً 👋</h2><p>إنت مين؟ اسمك هيظهر على التعديلات والمبيعات اللي بتعملها من الموبايل ده.</p>' +
    (names.length ? '<div class="names">' + names.map(n => '<button class="chip" data-n="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>' : '') +
    '<form class="form" id="nf"><label class="fld"><span>اسمك</span><input name="n" required placeholder="مثلا: هاني"></label><button class="btn pri wide" type="submit">يلا نبدأ</button></form></div>';
  const done = n => { n = (n || '').trim(); if (!n) return; settings.userName = n; saveSettings(); startApp(); };
  $('#app').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) done(b.dataset.n); });
  $('#nf').addEventListener('submit', e => { e.preventDefault(); done(e.target.n.value); });
}

/* ---------------- boot ---------------- */
let started = false;
function startApp() {
  renderShell();
  mountView();
  if (REMOTE) {
    if (!started) {
      started = true;
      window.addEventListener('online', async () => { S.online = true; S.netErr = false; renderStatus(); if (!sb) await initRemote(); flush(); fetchAll(); });
      window.addEventListener('offline', () => { S.online = false; renderStatus(); });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sb && S.session) { flush(); fetchAll(); } });
      setInterval(() => { if (S.outbox.length) flush(); }, 20000);
    }
    if (sb && S.session) { flush(); fetchAll().then(expiryReminder); subscribe(); }
  } else {
    expiryReminder();
  }
}
function expiryReminder() {
  if (LS.get('lastExpiryAlert') === today()) return;
  const ex = S.products.filter(p => expStatus(p) === 'expired').length;
  const dg = S.products.filter(p => expStatus(p) === 'danger').length;
  if (!ex && !dg) return;
  LS.set('lastExpiryAlert', today());
  dialog({
    title: '⏰ تنبيه صلاحية',
    body: (ex ? '<p><b style="color:var(--bad)">' + digits(ex) + ' صنف</b> صلاحيتهم خلصت.</p>' : '') + (dg ? '<p><b style="color:var(--bad)">' + digits(dg) + ' صنف</b> هيخلصوا خلال ' + digits(settings.dangerDays) + ' أيام.</p>' : ''),
    focus: false, actions: [{ label: 'وريني', cls: 'pri', value: true }, { label: 'بعدين', value: false }]
  }).then(v => { if (v) go('expiry'); });
}
async function boot() {
  applySettings();
  if (!REMOTE) {
    if (!S.products.length && !LS.get('seeded')) { importSeed(true); LS.set('seeded', true); }
    if (!settings.userName) { settings.userName = 'أنا'; saveSettings(); }
    return startApp();
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const ok = await initRemote();
  if (!ok) {
    if (S.products.length) { toast('مفيش إنترنت — شغالين على آخر نسخة محفوظة', 'bad'); return settings.userName ? startApp() : ensureName(); }
    $('#app').innerHTML = '<div class="boot"><div><b>مفيش إنترنت</b><p>أول مرة التطبيق محتاج إنترنت علشان يتحمل.</p><button class="btn pri" onclick="location.reload()">حاول تاني</button></div></div>';
    return;
  }
  if (!S.session) return renderLogin();
  ensureName();
}

boot();
})();
