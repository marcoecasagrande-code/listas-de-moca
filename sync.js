// Sincronização entre aparelhos (Firebase: login com Google + Realtime Database via REST).
// As listas ficam em /familia; só entra quem faz login com um e-mail liberado em /membros.
// A conta do dono libera as outras pessoas e diz qual é o nome de cada uma no app.
// Carregado antes do app.js: acompanha tudo o que o app grava no aparelho e envia; o que chega de outro aparelho é gravado aqui.
(() => {
  // Configuração pública do projeto (a proteção está nas regras do banco, não nesta chave)
  const CFG = { apiKey: 'AIzaSyBID0BhsCokaDlriTfPVJc0OkB4QeZ9Ybc', authDomain: 'listas-de-moca.firebaseapp.com', projectId: 'listas-de-moca' };
  const DB = 'https://listas-de-moca-default-rtdb.firebaseio.com';
  const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
  const ON_KEY = 'moema.sync.on', WHO_KEY = 'moema.sync.pessoa', META_KEY = 'moema.sync.meta', PEND_KEY = 'moema.sync.fila', OLD_CODE = 'moema.sync.codigo';
  const isList = (k) => k.startsWith('moema.estante.v1.') || k.startsWith('moema.lista.v1.');
  const isExtra = (k) => k.startsWith('moema.meta.v1.') || k.startsWith('moema.foto.') || k === 'moema.ingressos.vistos';
  // Chaves do Firebase não aceitam . $ # [ ] /  → tudo o que não for letra, número, _ ou - vira ~código~
  const enc = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, (c) => `~${c.codePointAt(0).toString(16)}~`);
  const dec = (s) => String(s).replace(/~([0-9a-f]+)~/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
  const mkey = (email) => String(email || '').trim().toLowerCase().replace(/\./g, ',');
  const rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem, rawGet = Storage.prototype.getItem;

  /* ---------- Onde as listas ficam guardadas no aparelho ----------
     O localStorage tem pouco espaço (no iPhone, cerca de 2,5 milhões de caracteres) e as listas com fotos passam disso:
     o que chegava da nuvem não conseguia ser gravado. As listas e fotos ficam agora no IndexedDB (sem esse limite),
     com uma cópia na memória para o app continuar lendo e gravando do mesmo jeito. As preferências pequenas seguem no localStorage. */
  const isBig = (k) => typeof k === 'string' && (isList(k) || k.startsWith('moema.foto.') || k.startsWith('moema.copia.'));
  const mem = new Map(); let memOn = false, idb = null, chan = null;
  const openDb = () => new Promise((ok, bad) => {
    const r = indexedDB.open('moema-dados', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error || new Error('idb')); r.onblocked = () => bad(new Error('idb bloqueado'));
  });
  const readAll = () => new Promise((ok, bad) => {
    const out = [], tx = idb.transaction('kv', 'readonly'), c = tx.objectStore('kv').openCursor();
    c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } };
    tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => bad(tx.error || new Error('idb'));
  });
  const writeMany = (pairs) => new Promise((ok, bad) => {
    const tx = idb.transaction('kv', 'readwrite'), s = tx.objectStore('kv');
    for (const [k, v] of pairs) { if (v == null) s.delete(k); else s.put(v, k); }
    tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => bad(tx.error || new Error('idb'));
  });
  const persist = (k, v) => {
    writeMany([[k, v]]).catch((e) => console.error('Não consegui guardar', k, e));
    try { if (chan) chan.postMessage({ k, v }); } catch {}
  };
  const boot = (async () => {
    let decided = false;
    const work = (async () => {
      idb = await openDb();
      const all = await readAll();
      if (decided) return;
      for (const [k, v] of all) mem.set(k, v);
      // O que ainda está no localStorage (versões anteriores do app) passa para o IndexedDB e só então sai de lá
      const move = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (isBig(k)) move.push(k); }
      const writes = move.map((k) => [k, rawGet.call(localStorage, k)]);
      for (const [k, v] of writes) mem.set(k, v);
      if (writes.length) await writeMany(writes);
      if (decided) { mem.clear(); return; }
      for (const k of move) rawRemove.call(localStorage, k);
      decided = true; memOn = true;
      try { chan = new BroadcastChannel('moema-dados'); chan.onmessage = (ev) => { const m = ev.data || {}; if (isBig(m.k)) { if (m.v == null) mem.delete(m.k); else mem.set(m.k, m.v); } }; } catch {}
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch {}
    })().catch((e) => { console.error(e); if (!decided) { decided = true; mem.clear(); } });
    // Se o IndexedDB não responder (acontece em alguns aparelhos), o app abre do jeito antigo em vez de ficar parado
    await Promise.race([work, new Promise((r) => setTimeout(r, 4000))]);
    if (!decided) { decided = true; mem.clear(); }
  })();
  window.moemaStoreReady = boot;
  const allKeys = () => { const s = new Set(mem.keys()); for (let i = 0; i < localStorage.length; i++) s.add(localStorage.key(i)); return [...s]; };

  const get = (k) => (memOn && isBig(k) ? (mem.has(k) ? mem.get(k) : null) : rawGet.call(localStorage, k));
  const put = (k, v) => { if (memOn && isBig(k)) { mem.set(k, String(v)); persist(k, String(v)); } else rawSet.call(localStorage, k, v); };
  const del = (k) => { if (memOn && isBig(k)) { if (mem.delete(k)) persist(k, null); } else rawRemove.call(localStorage, k); };
  Storage.prototype.getItem = function (k) { return this === localStorage && memOn && isBig(k) ? (mem.has(k) ? mem.get(k) : null) : rawGet.call(this, k); };
  const parse = (s, d) => { try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : d; } catch { return d; } };

  let on = get(ON_KEY) === '1';               // este aparelho já entrou com uma conta liberada
  if (on && get(ON_KEY + '.v') !== '2') { del(META_KEY); del(PEND_KEY); }
  let meta = parse(get(META_KEY), {});        // "chave|id" -> hora da versão que este aparelho tem
  let pend = parse(get(PEND_KEY), {});        // "chave|id" -> 1 (falta enviar)
  let auth = null, user = null, admin = false, person = get(WHO_KEY) || '';
  let es = null, flushTimer = 0, esTimer = 0, state = on ? 'connecting' : 'off', sdkPromise = null;
  let readyResolve; let ready = new Promise((r) => { readyResolve = r; });
  const listeners = new Set();
  const setState = (s) => { state = s; listeners.forEach((f) => { try { f(); } catch {} }); };
  const saveMeta = () => put(META_KEY, JSON.stringify(meta));
  const savePend = () => put(PEND_KEY, JSON.stringify(pend));
  const token = async () => (auth && auth.currentUser ? auth.currentUser.getIdToken() : '');
  const url = async (path, extra = '') => `${DB}/${path}.json?auth=${encodeURIComponent(await token())}${extra}`;

  // Quem já entrou neste aparelho cai direto no próprio nome ao abrir o app
  if (on && person) put('moema.perfil', person);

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
  // Cada pessoa só altera as próprias listas (as dos pets e o bar/drinks são da família): gravação em lista de outra pessoa é ignorada.
  // O bloqueio principal está nos botões (extras.js); este é a rede de segurança.
  const PEOPLE = ['Moema', 'Alice', 'Marco'];
  const SHARED = /^moema\.lista\.v1\.(drinks|bar|favdrinks)\./;
  const ownerOf = (k) => { if (typeof k !== 'string' || !(isList(k) || isExtra(k)) || SHARED.test(k)) return ''; const p = k.slice(k.lastIndexOf('.') + 1); return PEOPLE.includes(p) ? p : ''; };
  const denied = (k) => {
    if (!on || !PEOPLE.includes(person) || window.moemaLivre) return false;
    const o = ownerOf(k);
    if (!o || o === person) return false;
    try { if (typeof window.moemaDenied === 'function') window.moemaDenied(o); } catch {}
    return true;
  };
  Storage.prototype.setItem = function (k, v) {
    if (this === localStorage && denied(k)) return;
    const track = this === localStorage && on && (isList(k) || isExtra(k));
    const old = track ? this.getItem(k) : null;
    if (this === localStorage) put(k, v); else rawSet.call(this, k, v);
    if (track) onLocal(k, old, String(v));
  };
  Storage.prototype.removeItem = function (k) {
    if (this === localStorage && denied(k)) return;
    const track = this === localStorage && on && (isList(k) || isExtra(k));
    const old = track ? this.getItem(k) : null;
    if (this === localStorage) del(k); else rawRemove.call(this, k);
    if (track && old != null) onLocal(k, old, isExtra(k) ? '' : '{}');
  };

  function schedule(ms = 900) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms); }
  async function flush() {
    if (!on || !user || !person) return;
    const keys = Object.keys(pend);
    if (!keys.length) { if (es && navigator.onLine) setState('ok'); return; }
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
      const r = await fetch(await url('familia'), { method: 'PATCH', body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      for (const pk of keys) delete pend[pk];
      savePend(); setState('ok');
      if (Object.keys(pend).length) schedule(300); else cleanupOld();
    } catch (err) {
      setState(navigator.onLine ? 'error' : 'offline');
      schedule(15000);
    }
  }
  // Depois que tudo subiu pelo login, apaga a cópia antiga que ficava protegida só pelo código da família
  async function cleanupOld() {
    const c = get(OLD_CODE);
    if (!c) return;
    try { const r = await fetch(`${DB}/familias/${c}.json`, { method: 'DELETE' }); if (r.ok || r.status === 401) del(OLD_CODE); } catch {}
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
        if (it.val.u > mine || (it.val.u === mine && !pend[it.k] && cur !== (it.val.j || ''))) { if (cur !== it.val.j) { put(it.k, it.val.j || ''); extras = true; } meta[it.k] = it.val.u; delete pend[it.k]; }
        else if (it.val.u < mine && cur !== it.val.j) { pend[it.k] = 1; pushed = true; }
        continue;
      }
      if (!isList(it.k)) continue;
      const pk = `${it.k}|${it.id}`; seen.add(pk);
      const obj = cache[it.k] || (cache[it.k] = parse(get(it.k), {}));
      const cur = obj[it.id];
      const mine = meta[pk] || (cur ? (Number(cur.updatedAt) || 1) : 0);
      // Mesma hora mas conteúdo diferente (ou item faltando): o aparelho anotou que recebeu e não conseguiu gravar → vale o da nuvem
      const stale = it.val.u === mine && !pend[pk] && (it.val.x ? !!cur : JSON.stringify(cur) !== it.val.j);
      if (it.val.u > mine || stale) {
        if (it.val.x) { if (cur) { delete obj[it.id]; dirty.add(it.k); } }
        else { const e = parse(it.val.j, null); if (e && e.book) { if (JSON.stringify(cur) !== it.val.j) { obj[it.id] = e; dirty.add(it.k); } } }
        meta[pk] = it.val.u; delete pend[pk];
      } else if (it.val.u < mine) { pend[pk] = 1; pushed = true; }
    }
    if (full) { // primeira carga: o que só existe neste aparelho sobe
      for (const k of allKeys()) {
        if (isList(k)) {
          for (const [id, e] of Object.entries(cache[k] || parse(get(k), {}))) {
            const pk = `${k}|${id}`;
            if (!seen.has(pk)) { meta[pk] = meta[pk] || Number(e && e.updatedAt) || Date.now(); pend[pk] = 1; pushed = true; }
          }
        } else if (isExtra(k) && !seen.has(k)) { meta[k] = meta[k] || Date.now(); pend[k] = 1; pushed = true; }
      }
    }
    for (const k of dirty) {
      try { put(k, JSON.stringify(cache[k])); }
      catch (e) { // sem espaço neste aparelho: esquece a hora dessa lista para tentar de novo na próxima carga, sem travar as outras
        console.error(e);
        for (const pk of Object.keys(meta)) if (pk.startsWith(`${k}|`)) delete meta[pk];
      }
    }
    try { saveMeta(); savePend(); } catch (e) { console.error(e); }
    if (dirty.size || extras) { try { if (typeof window.moemaSyncRefresh === 'function') window.moemaSyncRefresh([...dirty], extras); } catch (e) { console.error(e); } }
    if (pushed) schedule(200); else if (!Object.keys(pend).length) { setState('ok'); if (full) cleanupOld(); }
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
  async function connect() {
    disconnect();
    if (!on || !user || !person) return;
    if (!navigator.onLine) { setState('offline'); return; }
    setState('connecting');
    let u; try { u = await url('familia'); } catch { setState('error'); retry(); return; }
    es = new EventSource(u);
    es.addEventListener('put', onEvent);
    es.addEventListener('patch', onEvent);
    es.addEventListener('auth_revoked', () => retry(500)); // o passe de acesso vence a cada hora: reconecta com um novo
    es.addEventListener('cancel', () => { setState('error'); retry(30000); });
    es.onerror = () => { if (!on) return; setState(navigator.onLine ? 'error' : 'offline'); if (es && es.readyState === 2) retry(); };
    clearTimeout(esTimer); esTimer = setTimeout(() => connect(), 50 * 60 * 1000);
  }
  let retryTimer = 0;
  function retry(ms = 8000) { clearTimeout(retryTimer); retryTimer = setTimeout(() => { if (on && user && person && navigator.onLine) connect(); }, ms); }
  function disconnect() { clearTimeout(esTimer); if (es) { es.close(); es = null; } }

  window.addEventListener('online', () => { if (on && user) { connect(); schedule(500); } });
  window.addEventListener('offline', () => { if (on) setState('offline'); });
  document.addEventListener('visibilitychange', () => { if (on && user && document.visibilityState === 'visible' && (!es || es.readyState === 2)) connect(); });

  /* ---------- Login ---------- */
  function loadScript(src) {
    return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('sem internet')); document.head.appendChild(s); });
  }
  function sdk() {
    if (!sdkPromise) {
      sdkPromise = (async () => {
        await loadScript(`${SDK}firebase-app-compat.js`);
        await loadScript(`${SDK}firebase-auth-compat.js`);
        window.firebase.initializeApp(CFG);
        auth = window.firebase.auth();
        auth.onAuthStateChanged(onUser);
        return auth;
      })().catch((e) => { sdkPromise = null; throw e; });
    }
    return sdkPromise;
  }
  async function onUser(u) {
    user = u || null; admin = false;
    if (!user) { disconnect(); if (on) setState('signedout'); else setState('off'); return; }
    try {
      // O dono consegue ler a lista inteira de pessoas; os outros só a própria linha
      const all = await fetch(await url('membros'));
      admin = all.ok;
      let who = '';
      if (admin) { const m = (await all.json()) || {}; who = m[mkey(user.email)] || ''; }
      else { const r = await fetch(await url(`membros/${mkey(user.email)}`)); who = r.ok ? ((await r.json()) || '') : ''; }
      if (!who && !admin) { disconnect(); setState('denied'); return; }
      if (!who) { setState('choose'); return; } // dono ainda sem nome: o app pergunta
      startAs(who);
    } catch (e) { setState(navigator.onLine ? 'error' : 'offline'); retry(); }
  }
  function startAs(who) {
    const first = !on || person !== who;
    if (!on || get(ON_KEY + '.v') !== '2') { meta = {}; pend = {}; saveMeta(); savePend(); }
    on = true; person = who;
    put(ON_KEY, '1'); put(ON_KEY + '.v', '2'); put(WHO_KEY, who);
    if (!readyResolve) ready = new Promise((r) => { readyResolve = r; });
    if (first) { try { if (typeof window.moemaSyncPerson === 'function') window.moemaSyncPerson(who); } catch (e) { console.error(e); } }
    connect();
  }
  // Botão oficial do Google desenhado dentro do app: o login vai direto ao Google, sem passar pelo endereço firebaseapp.com
  // (que algumas redes não alcançam); o passe devolvido pelo Google é trocado pelo acesso ao banco.
  const CLIENT_ID = '699482237884-bfthll36baf9v48hr6gc8mevpjkbkcrb.apps.googleusercontent.com';
  let gsiPromise = null;
  function gsi() {
    if (!gsiPromise) {
      gsiPromise = loadScript('https://accounts.google.com/gsi/client').then(() => {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID, ux_mode: 'popup', auto_select: false,
          callback: async (resp) => {
            try {
              setState('connecting');
              await sdk();
              await auth.signInWithCredential(window.firebase.auth.GoogleAuthProvider.credential(resp.credential));
            } catch (e) { console.error(e); lastError = String((e && (e.code || e.message)) || e); setState('error'); }
          },
        });
      }).catch((e) => { gsiPromise = null; throw e; });
    }
    return gsiPromise;
  }
  let lastError = '';
  async function mountButton(el) {
    await gsi();
    if (!el.isConnected) return;
    el.innerHTML = '';
    window.google.accounts.id.renderButton(el, { type: 'standard', theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: 'pt-BR' });
  }
  async function signOut() {
    disconnect(); on = false; person = ''; meta = {}; pend = {};
    [ON_KEY, ON_KEY + '.v', WHO_KEY, META_KEY, PEND_KEY].forEach(del);
    try { await sdk(); await auth.signOut(); } catch {}
    user = null; admin = false; setState('off');
  }
  // Só para o dono: liberar pessoas
  async function members() { const r = await fetch(await url('membros')); if (!r.ok) throw new Error('sem permissão'); return (await r.json()) || {}; }
  async function setMember(email, name) {
    const k = mkey(email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email).trim())) throw new Error('e-mail inválido');
    const r = await fetch(await url(`membros/${k}`), { method: 'PUT', body: JSON.stringify(name) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (user && mkey(user.email) === k) startAs(name);
  }
  async function removeMember(email) {
    const r = await fetch(await url(`membros/${mkey(email)}`), { method: 'DELETE' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  }

  window.moemaSync = {
    enabled: () => on, state: () => state, pending: () => Object.keys(pend).length,
    user: () => (user ? { email: user.email, name: user.displayName || '' } : null), isAdmin: () => admin, person: () => person,
    whenReady: (ms = 8000) => (on ? Promise.race([ready, new Promise((r) => setTimeout(r, ms))]) : Promise.resolve()),
    onChange: (f) => listeners.add(f), mountButton, lastError: () => lastError, signOut, members, setMember, removeMember, flush,
    emailOf: (k) => String(k).replace(/,/g, '.'),
  };

  if (on) boot.then(() => sdk()).catch(() => setState('offline')); // sem internet: o app segue funcionando e envia depois
  else { readyResolve(false); readyResolve = null; }
  window.addEventListener('online', () => { if (on && !auth) sdk().catch(() => {}); });
})();
