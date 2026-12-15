// Sincronização entre aparelhos (Firebase Realtime Database, via REST).
// As listas ficam em /familias/<código>/…; só quem tem o código da família lê ou grava.
// Carregado antes do app.js: acompanha tudo o que o app grava no aparelho e envia; o que chega de outro aparelho é gravado aqui.
(() => {
  const DB = 'https://listas-de-moca-default-rtdb.firebaseio.com';
  const CODE_KEY = 'moema.sync.codigo', META_KEY = 'moema.sync.meta', PEND_KEY = 'moema.sync.fila';
  const isList = (k) => k.startsWith('moema.estante.v1.') || k.startsWith('moema.lista.v1.');
  const isExtra = (k) => k.startsWith('moema.meta.v1.') || k.startsWith('moema.foto.') || k === 'moema.ingressos.vistos';
  // Chaves do Firebase não aceitam . $ # [ ] /  → tudo o que não for letra, número, _ ou - vira ~código~
  const enc = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, (c) => `~${c.codePointAt(0).toString(16)}~`);
  const dec = (s) => String(s).replace(/~([0-9a-f]+)~/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
  const rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  const get = (k) => localStorage.getItem(k);
  const put = (k, v) => rawSet.call(localStorage, k, v);
  const parse = (s, d) => { try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : d; } catch { return d; } };

  let code = get(CODE_KEY) || '';
  let meta = parse(get(META_KEY), {});       // "chave|id" -> hora da versão que este aparelho tem
  let pend = parse(get(PEND_KEY), {});       // "chave|id" -> 1 (falta enviar)
  let es = null, flushTimer = 0, state = 'off', lastOk = 0, firstDone = null;
  let readyResolve; let ready = new Promise((r) => { readyResolve = r; });
  const listeners = new Set();
  const setState = (s) => { state = s; if (s === 'ok') lastOk = Date.now(); listeners.forEach((f) => { try { f(); } catch {} }); };
  const saveMeta = () => put(META_KEY, JSON.stringify(meta));
  const savePend = () => put(PEND_KEY, JSON.stringify(pend));
  const base = () => `${DB}/familias/${code}`;

  /* ---------- Do aparelho para a nuvem ---------- */
  function onLocal(k, oldV, newV) {
    const now = Date.now();
    if (isExtra(k)) {
      if (oldV === newV) return;
      meta[k] = now; pend[k] = 1;
    } else {
      const a = parse(oldV, {}), b = parse(newV, {});
      let changed = false;
      for (const id of Object.keys(b)) if (JSON.stringify(a[id]) !== JSON.stringify(b[id])) { meta[`${k}|${id}`] = now; pend[`${k}|${id}`] = 1; changed = true; }
      for (const id of Object.keys(a)) if (!(id in b)) { meta[`${k}|${id}`] = now; pend[`${k}|${id}`] = 1; changed = true; }
      if (!changed) return;
    }
    saveMeta(); savePend(); schedule();
  }
  Storage.prototype.setItem = function (k, v) {
    const track = this === localStorage && code && (isList(k) || isExtra(k));
    const old = track ? this.getItem(k) : null;
    rawSet.call(this, k, v);
    if (track) onLocal(k, old, String(v));
  };
  Storage.prototype.removeItem = function (k) {
    const track = this === localStorage && code && (isList(k) || isExtra(k));
    const old = track ? this.getItem(k) : null;
    rawRemove.call(this, k);
    if (track && old != null) onLocal(k, old, isExtra(k) ? '' : '{}');
  };

  function schedule(ms = 900) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms); }
  async function flush() {
    if (!code) return;
    const keys = Object.keys(pend);
    if (!keys.length) { if (state !== 'off' && navigator.onLine) setState('ok'); return; }
    if (!navigator.onLine) { setState('offline'); return; }
    const body = {};
    for (const pk of keys) {
      const i = pk.indexOf('|');
      if (i < 0) { // extra: valor inteiro
        body[`e/${enc(pk)}`] = { u: meta[pk] || Date.now(), j: get(pk) || '' };
      } else {
        const k = pk.slice(0, i), id = pk.slice(i + 1);
        const e = parse(get(k), {})[id];
        body[`d/${enc(k)}/${enc(id)}`] = e ? { u: meta[pk] || Date.now(), j: JSON.stringify(e) } : { u: meta[pk] || Date.now(), x: 1 };
      }
    }
    setState('sending');
    try {
      const r = await fetch(`${base()}.json`, { method: 'PATCH', body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      for (const pk of keys) delete pend[pk];
      savePend(); setState('ok');
      if (Object.keys(pend).length) schedule(300);
    } catch (err) {
      setState(navigator.onLine ? 'error' : 'offline');
      schedule(15000);
    }
  }

  /* ---------- Da nuvem para o aparelho ---------- */
  function ingest(parts, data, out) { // achata o que chegou em itens {k, id?, val}
    if (data == null || typeof data !== 'object') return;
    const depth = parts[0] === 'e' ? 2 : 3; // e/<chave>  ou  d/<lista>/<id>
    if (parts.length === depth && (parts[0] === 'e' || parts[0] === 'd')) {
      if (!('u' in data)) return;
      if (parts[0] === 'e') out.push({ k: dec(parts[1]), val: data });
      else out.push({ k: dec(parts[1]), id: dec(parts[2]), val: data });
      return;
    }
    if (parts.length >= depth && parts.length > 0) return;
    // nível intermediário: as chaves podem vir com vários níveis juntos ("d/lista/id"), como nas gravações em lote
    for (const [k, v] of Object.entries(data)) ingest([...parts, ...k.split('/').filter(Boolean)], v, out);
  }
  function applyRemote(items, full) {
    const cache = {}, dirty = new Set(); let extras = false, pushed = false;
    const seen = new Set();
    for (const it of items) {
      if (it.id == null) { // extra
        if (!isExtra(it.k)) continue;
        seen.add(it.k);
        const cur = get(it.k), mine = meta[it.k] || (cur != null ? 1 : 0);
        if (it.val.u > mine) { if (cur !== it.val.j) { put(it.k, it.val.j || ''); extras = true; } meta[it.k] = it.val.u; delete pend[it.k]; }
        else if (it.val.u < mine && cur !== it.val.j) { pend[it.k] = 1; pushed = true; }
        continue;
      }
      if (!isList(it.k)) continue;
      const pk = `${it.k}|${it.id}`; seen.add(pk);
      const obj = cache[it.k] || (cache[it.k] = parse(get(it.k), {}));
      const cur = obj[it.id];
      const mine = meta[pk] || (cur ? (Number(cur.updatedAt) || 1) : 0);
      if (it.val.u > mine) {
        if (it.val.x) { if (cur) { delete obj[it.id]; dirty.add(it.k); } }
        else { const e = parse(it.val.j, null); if (e && e.book) { if (JSON.stringify(cur) !== it.val.j) { obj[it.id] = e; dirty.add(it.k); } } }
        meta[pk] = it.val.u; delete pend[pk];
      } else if (it.val.u < mine) { pend[pk] = 1; pushed = true; }
    }
    if (full) { // primeira carga: o que só existe neste aparelho sobe
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (isList(k)) {
          for (const [id, e] of Object.entries(cache[k] || parse(get(k), {}))) {
            const pk = `${k}|${id}`;
            if (!seen.has(pk)) { meta[pk] = meta[pk] || Number(e && e.updatedAt) || Date.now(); pend[pk] = 1; pushed = true; }
          }
        } else if (isExtra(k) && !seen.has(k)) { meta[k] = meta[k] || Date.now(); pend[k] = 1; pushed = true; }
      }
    }
    for (const k of dirty) put(k, JSON.stringify(cache[k]));
    saveMeta(); savePend();
    if (dirty.size || extras) { try { if (typeof window.moemaSyncRefresh === 'function') window.moemaSyncRefresh([...dirty], extras); } catch (e) { console.error(e); } }
    if (pushed) schedule(200); else if (!Object.keys(pend).length) setState('ok');
  }

  function onEvent(ev) {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (!m) return;
    const parts = String(m.path || '/').split('/').filter(Boolean);
    const out = []; ingest(parts, m.data, out);
    const full = ev.type === 'put' && parts.length === 0;
    applyRemote(out, full);
    if (full && readyResolve) { readyResolve(true); readyResolve = null; }
  }
  function connect() {
    disconnect();
    if (!code) { setState('off'); return; }
    if (!navigator.onLine) { setState('offline'); return; }
    setState('connecting');
    es = new EventSource(`${base()}.json`);
    es.addEventListener('put', onEvent);
    es.addEventListener('patch', onEvent);
    es.addEventListener('cancel', () => { setState('error'); });
    es.onerror = () => { if (state !== 'off') setState(navigator.onLine ? 'error' : 'offline'); }; // o navegador tenta de novo sozinho
  }
  function disconnect() { if (es) { es.close(); es = null; } }

  window.addEventListener('online', () => { if (code) { connect(); schedule(500); } });
  window.addEventListener('offline', () => { if (code) setState('offline'); });
  document.addEventListener('visibilitychange', () => { if (code && document.visibilityState === 'visible' && (!es || es.readyState === 2)) connect(); });

  /* ---------- Ligar e desligar ---------- */
  const validCode = (c) => /^[A-Za-z0-9_-]{24,64}$/.test(c);
  function newCode() {
    const abc = 'abcdefghijkmnpqrstuvwxyz23456789'; const a = new Uint8Array(32); crypto.getRandomValues(a);
    return [...a].map((n) => abc[n % abc.length]).join('');
  }
  function enable(c) {
    c = String(c || '').trim();
    if (!validCode(c)) return false;
    if (c !== code) { meta = {}; pend = {}; saveMeta(); savePend(); }
    code = c; put(CODE_KEY, c);
    ready = new Promise((r) => { readyResolve = r; });
    connect();
    return true;
  }
  function disable() {
    disconnect(); code = ''; meta = {}; pend = {};
    rawRemove.call(localStorage, CODE_KEY); rawRemove.call(localStorage, META_KEY); rawRemove.call(localStorage, PEND_KEY);
    setState('off');
  }

  window.moemaSync = {
    enabled: () => !!code, code: () => code, state: () => state, lastOk: () => lastOk, pending: () => Object.keys(pend).length,
    whenReady: (ms = 8000) => (code ? Promise.race([ready, new Promise((r) => setTimeout(r, ms))]) : Promise.resolve()),
    onChange: (f) => listeners.add(f), enable, disable, newCode, validCode, flush,
  };

  // Convite: abrir o app com #familia=<código> conecta este aparelho
  const inv = (location.hash.match(/familia=([A-Za-z0-9_-]{24,64})/) || [])[1];
  if (inv) {
    history.replaceState(null, '', location.pathname + location.search);
    if (inv !== code) window.moemaSyncInvite = inv; // o app pergunta antes de conectar
  }
  if (code) connect(); else readyResolve(false);
})();
