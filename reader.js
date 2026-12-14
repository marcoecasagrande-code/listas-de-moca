'use strict';
/* ========== Leitor de livros (EPUB, Kindle sem proteção, PDF, FB2, CBZ e TXT) ==========
   Usa a biblioteca livre foliate-js. Os arquivos ficam guardados no aparelho (IndexedDB)
   e a posição de leitura é salva sozinha a cada virada de página. */

const FOLIATE_URL = 'https://cdn.jsdelivr.net/gh/johnfactotum/foliate-js@78914aef4466eb960965702401634c2cb348e9b1/view.js'; // versão fixa (maio/2026)
const BOOK_ACCEPT = '.epub,.mobi,.azw,.azw3,.prc,.fb2,.cbz,.pdf,.txt';

// Guarda os arquivos dos livros no aparelho
const Files = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('livros-de-moema', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('files', mode);
      const rq = fn(t.objectStore('files'));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  };
  return {
    get: (id) => run('readonly', (s) => s.get(id)),
    put: (id, v) => run('readwrite', (s) => s.put(v, id)),
    del: (id) => run('readwrite', (s) => s.delete(id)),
  };
})();

const SET_KEY = 'moema.leitor.v1';
const rset = Object.assign({ font: 100, theme: 'sepia' }, loadJSON(SET_KEY, {}));
const THEMES = {
  light: { bg: '#ffffff', fg: '#1f2420', link: '#2f6b57' },
  sepia: { bg: '#f4ecd8', fg: '#3b2f22', link: '#8a5a1c' },
  dark: { bg: '#1b1d1c', fg: '#d9d6cf', link: '#8fc7b0' },
};
const R = { id: null, kind: null, view: null, txt: null, timer: null, dragging: false };

const extOf = (name) => (String(name).split('.').pop() || '').toLowerCase();

/* ---------- Guardar / remover arquivo ---------- */
async function saveFile(id, blob, name) {
  const b = books.get(id);
  if (!b) return;
  name = name || 'livro.epub';
  const ext = extOf(name);
  if (ext === 'kfx' || ext === 'acsm') {
    toast('Esse formato é protegido e só abre no app oficial (Kindle / Adobe).');
    return;
  }
  if (!BOOK_ACCEPT.split(',').includes('.' + ext)) {
    toast('Formato não suportado. Use EPUB, MOBI, AZW3, PDF ou TXT.');
    return;
  }
  try {
    await Files.put(fileKey(id), { blob: new File([blob], name, { type: blob.type || '' }), name });
  } catch {
    toast('Não foi possível guardar o arquivo neste aparelho (falta de espaço?).');
    return;
  }
  if (!shelf[id]) addOrUpdate(id, 'reading');
  shelf[id].file = { name, size: blob.size };
  delete shelf[id].reader;
  saveShelf();
  refresh(id);
  if ($('#detail').open) $('#detail').close();
  openReader(id);
}

async function removeFile(id) {
  const e = shelf[id];
  if (!e) return;
  await Files.del(fileKey(id)).catch(() => {});
  delete e.file;
  delete e.reader;
  saveShelf();
  refresh(id);
  toast('Arquivo removido do aparelho');
}

// Tenta trazer um download gratuito direto para dentro do app
async function fetchIntoApp(id, url, btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Baixando o livro…'; }
  try {
    let fileUrl = url, name;
    const m = url.match(/archive\.org\/details\/([^/?#]+)/);
    if (m) {
      const ia = decodeURIComponent(m[1]);
      const meta = await getJSON(`https://archive.org/metadata/${encodeURIComponent(ia)}`, 15000);
      const files = (meta.files || []).filter((f) => f.private !== 'true' && !/_encrypted|_lcp/i.test(f.name));
      const pick = files.find((f) => /\.epub$/i.test(f.name))
        || files.find((f) => /\.pdf$/i.test(f.name) && !/_bw\.pdf$/i.test(f.name) && Number(f.size || 0) < 80 * 1048576);
      if (!pick) throw new Error('sem arquivo aberto');
      name = pick.name;
      fileUrl = `https://cors.archive.org/cors/${encodeURIComponent(ia)}/${encodeURIComponent(pick.name)}`; // endereço do Internet Archive que aceita download direto
    } else {
      name = (new URL(url).pathname.split('/').pop() || 'livro').replace(/\.epub.*$/i, '') + '.epub';
    }
    const r = await fetch(fileUrl);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    if (blob.size < 2000) throw new Error('arquivo vazio');
    await saveFile(id, blob, name);
  } catch {
    toast('Não deu para baixar sozinho. Abra o livro, baixe pelo link e use “Abrir arquivo do aparelho”.');
    renderReaderBox(id);
    refresh(id);
  }
}

/* ---------- Abrir o leitor ---------- */
function setMsg(html) {
  const m = $('#r-msg');
  m.hidden = !html;
  m.innerHTML = html || '';
}

function applyTheme() {
  const d = $('#reader');
  d.dataset.theme = rset.theme;
  const t = THEMES[rset.theme];
  if (R.kind === 'book' && R.view && R.view.renderer && R.view.renderer.setStyles) {
    R.view.renderer.setStyles(`
      @namespace epub "http://www.idpf.org/2007/ops";
      html { color: ${t.fg} !important; font-size: ${rset.font}% !important; }
      body { color: ${t.fg} !important; background: transparent !important; }
      p, li, blockquote, dd { line-height: 1.6; }
      a:any-link { color: ${t.link} !important; }
      img, svg { max-width: 100%; }
    `);
  }
  if (R.kind === 'txt' && R.txt) R.txt.style.fontSize = (rset.font / 100) * 18 + 'px';
}

function showPos(percent) {
  const p = Math.max(0, Math.min(1, percent || 0));
  $('#r-pct').textContent = Math.round(p * 100) + '%';
  if (!R.dragging) $('#r-range').value = Math.round(p * 1000);
}

function savePos(data) {
  const e = shelf[R.id];
  if (!e) return;
  e.reader = Object.assign({}, e.reader, data, { updatedAt: Date.now() });
  if (e.book.pages && data.percent != null) e.page = Math.round(data.percent * e.book.pages);
  showPos(e.reader.percent);
  clearTimeout(R.timer);
  R.timer = setTimeout(saveShelf, 700);
}

async function openReader(id) {
  const e = shelf[id];
  if (!e || !e.file) return;
  const d = $('#reader');
  closeCurrent();
  R.id = id;
  $('#r-title').textContent = e.book.title;
  $('#r-toc').hidden = true;
  $('#r-tocBtn').hidden = true;
  showPos(e.reader && e.reader.percent);
  applyTheme();
  setMsg('<p>Abrindo o livro…</p>');
  if (!d.open) d.showModal();

  let rec;
  try { rec = await Files.get(fileKey(id)); } catch { rec = null; }
  if (!rec || !rec.blob) {
    setMsg('<p>O arquivo deste livro não está mais neste aparelho.</p><p>Abra a ficha do livro e escolha o arquivo de novo.</p>');
    return;
  }
  try {
    if (extOf(rec.name) === 'txt') await openTxt(rec, e);
    else await openBook(rec, e);
    setMsg('');
    if (e.status === 'want') { e.status = 'reading'; e.startedAt = e.startedAt || Date.now(); saveShelf(); }
  } catch (err) {
    console.error(err);
    closeCurrent();
    const kindle = ['mobi', 'azw', 'azw3', 'prc'].includes(extOf(rec.name));
    setMsg(kindle
      ? '<p><strong>Não foi possível abrir este livro Kindle.</strong></p><p>Livros comprados na Amazon têm proteção (DRM) e só abrem no aplicativo Kindle oficial. O app abre arquivos Kindle sem proteção (MOBI, AZW3).</p>'
      : '<p><strong>Não foi possível abrir este arquivo.</strong></p><p>Ele pode estar danificado, protegido (DRM) ou você pode estar sem internet no primeiro uso do leitor.</p>');
  }
}

async function openBook(rec, e) {
  await import(FOLIATE_URL);
  const saved = Object.assign({}, e.reader); // posição guardada antes de abrir
  const view = document.createElement('foliate-view');
  R.view = view;
  R.kind = 'book';
  $('#r-view').append(view);
  await view.open(rec.blob instanceof File ? rec.blob : new File([rec.blob], rec.name));
  view.addEventListener('relocate', (ev) => {
    const { fraction, cfi, range } = ev.detail || {};
    R.range = range || null;
    savePos({ cfi: cfi || null, percent: fraction || 0 });
    if (A.waiting) { const w = A.waiting; A.waiting = null; w(true); }
  });
  const lang = view.book && view.book.metadata && view.book.metadata.language;
  R.lang = (Array.isArray(lang) ? lang[0] : lang) || 'pt-BR';
  view.addEventListener('load', (ev) => {
    const doc = ev.detail && ev.detail.doc;
    if (doc) doc.addEventListener('keydown', onKey);
  });
  const r = view.renderer;
  if (r && r.setAttribute) {
    r.setAttribute('flow', 'paginated');
    r.setAttribute('max-inline-size', '720px');
    r.setAttribute('margin', '28px');
  }
  applyTheme();
  const last = saved.cfi;
  if (view.init) await view.init({ lastLocation: last || undefined, showTextStart: !last });
  else if (last) await view.goTo(last);
  else await r.next();
  if (!last && saved.percent && view.goToFraction) await view.goToFraction(saved.percent);
  buildToc((view.book && view.book.toc) || []);
}

async function openTxt(rec, e) {
  const buf = await rec.blob.arrayBuffer();
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { text = new TextDecoder('windows-1252').decode(buf); }
  const box = document.createElement('div');
  box.className = 'r-txt';
  box.tabIndex = 0;
  box.innerHTML = text.replace(/\r/g, '').split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join('');
  R.txt = box;
  R.kind = 'txt';
  $('#r-view').append(box);
  applyTheme();
  const max = () => Math.max(1, box.scrollHeight - box.clientHeight);
  await new Promise((r) => requestAnimationFrame(r));
  box.scrollTop = ((e.reader && e.reader.percent) || 0) * max();
  let tick;
  box.addEventListener('scroll', () => {
    clearTimeout(tick);
    tick = setTimeout(() => savePos({ percent: box.scrollTop / max() }), 150);
  });
  box.focus();
}

function buildToc(toc) {
  const flat = [];
  const walk = (items, depth) => (items || []).forEach((it) => {
    if (it.href) flat.push({ label: it.label || '—', href: it.href, depth });
    walk(it.subitems, depth + 1);
  });
  walk(toc, 0);
  $('#r-tocBtn').hidden = !flat.length;
  $('#r-toc').innerHTML = '<h3>Sumário</h3>' + flat.map((it, i) =>
    `<button data-act="r-goto" data-i="${i}" style="padding-left:${12 + it.depth * 16}px">${esc(String(it.label).trim())}</button>`).join('');
  R.toc = flat;
}

/* ---------- Ouvir o livro (leitura em voz alta com a voz do aparelho) ---------- */
const A = { on: false, token: 0, waiting: null, txtStart: null, txtEnd: null };

function pickVoice(lang) {
  const voices = speechSynthesis.getVoices();
  const want = String(lang || 'pt-BR').replace('_', '-').toLowerCase();
  const l = (v) => v.lang.replace('_', '-').toLowerCase();
  return voices.find((v) => l(v) === want)
    || (want.startsWith('pt') && voices.find((v) => l(v) === 'pt-br'))
    || voices.find((v) => l(v).slice(0, 2) === want.slice(0, 2)) || null;
}

function chunks(text) {
  const parts = text.replace(/\s+/g, ' ').trim().match(/[^.!?…;:]+[.!?…;:]*["”’»)]*\s*/g) || [];
  const out = [];
  let cur = '';
  parts.forEach((p) => {
    if ((cur + p).length > 220 && cur) { out.push(cur); cur = ''; }
    cur += p;
  });
  if (cur.trim()) out.push(cur);
  return out;
}

function speakText(text, token) {
  return new Promise((res) => {
    const parts = chunks(text);
    const voice = pickVoice(R.lang);
    let i = 0;
    const next = () => {
      if (token !== A.token) return res(false);
      if (i >= parts.length) return res(true);
      const u = new SpeechSynthesisUtterance(parts[i++]);
      u.lang = voice ? voice.lang : (R.lang || 'pt-BR');
      if (voice) u.voice = voice;
      u.rate = rset.rate || 1;
      u.onend = next;
      u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? res(false) : next());
      A.utter = u; // evita que o navegador descarte a fala no meio
      speechSynthesis.speak(u);
    };
    next();
  });
}

// Texto a ler agora: trecho selecionado, ou a página que está na tela
function currentText() {
  if (R.kind === 'book' && R.view) {
    let sel = '';
    try {
      (R.view.renderer.getContents() || []).forEach((c) => { sel = sel || String(c.doc.getSelection() || '').trim(); });
    } catch { /* ignora */ }
    if (sel) return { text: sel, sel: true };
    if (!R.range) return { text: '' };
    try { // separa títulos e parágrafos para a voz fazer pausa entre eles
      const frag = R.range.cloneContents();
      frag.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,div,br,blockquote,tr').forEach((el) => el.after('. \n'));
      return { text: frag.textContent.replace(/([.!?…:;])\s*\. \n/g, '$1 \n') };
    } catch { return { text: R.range.toString() }; }
  }
  if (R.kind === 'txt' && R.txt) {
    const sel = String(getSelection() || '').trim();
    if (sel) return { text: sel, sel: true };
    const box = R.txt, ps = [...box.children];
    let i = A.txtStart != null ? A.txtStart : Math.max(0, ps.findIndex((p) => p.offsetTop + p.offsetHeight > box.scrollTop));
    const limit = box.scrollTop + box.clientHeight;
    const start = i;
    let text = '';
    while (i < ps.length && (i === start || ps[i].offsetTop + ps[i].offsetHeight <= limit)) text += ps[i++].textContent + '\n';
    A.txtEnd = i;
    return { text };
  }
  return { text: '' };
}

function advance() {
  if (R.kind === 'txt' && R.txt) {
    const ps = R.txt.children;
    if (A.txtEnd == null || A.txtEnd >= ps.length) return Promise.resolve(false);
    A.txtStart = A.txtEnd;
    R.txt.scrollTop = ps[A.txtStart].offsetTop - 12;
    return Promise.resolve(true);
  }
  if (R.kind === 'book' && R.view) {
    const before = (shelf[R.id] && shelf[R.id].reader && shelf[R.id].reader.percent) || 0;
    return new Promise((res) => {
      const t = setTimeout(() => { A.waiting = null; res(false); }, 7000);
      A.waiting = () => {
        clearTimeout(t);
        const now = (shelf[R.id] && shelf[R.id].reader && shelf[R.id].reader.percent) || 0;
        res(now !== before || now < 1);
      };
      R.view.goRight();
    });
  }
  return Promise.resolve(false);
}

function audioUI() {
  $('#r-speakBtn').classList.toggle('on', A.on);
  $('#r-speakBtn').textContent = A.on ? '⏹ Parar' : '🔊 Ouvir';
  $('#r-audio').hidden = !A.on;
  $('#r-amode').value = rset.amode || 'book';
  $('#r-rate').value = String(rset.rate || 1);
}

async function startAudio() {
  if (!('speechSynthesis' in window)) { toast('Este navegador não tem leitura em voz alta.'); return; }
  speechSynthesis.cancel();
  A.on = true;
  A.txtStart = null;
  const token = ++A.token;
  audioUI();
  let empties = 0, spoke = false;
  while (A.on && token === A.token) {
    const { text, sel } = currentText();
    if (text.trim()) {
      empties = 0; spoke = true;
      if (!(await speakText(text, token))) break;
    } else if (++empties > 8) break;
    if (sel || (rset.amode || 'book') === 'page') break;
    if (!(await advance())) break;
  }
  if (token === A.token) {
    stopAudio();
    if (!spoke) toast('Não encontrei texto para ler nesta parte (pode ser imagem ou PDF digitalizado).');
  }
}

function stopAudio() {
  A.on = false;
  A.token++;
  A.waiting = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  audioUI();
}

function closeCurrent() {
  if (A.on) stopAudio();
  clearTimeout(R.timer);
  if (R.view) { try { R.view.close && R.view.close(); } catch { /* ignora */ } R.view.remove(); }
  if (R.txt) R.txt.remove();
  R.view = null; R.txt = null; R.kind = null; R.toc = null;
  $('#r-view').innerHTML = '';
}

function turn(dir) {
  if (R.kind === 'book' && R.view) (dir > 0 ? R.view.goRight() : R.view.goLeft());
  if (R.kind === 'txt' && R.txt) R.txt.scrollBy({ top: dir * R.txt.clientHeight * 0.9, behavior: 'smooth' });
}

function onKey(ev) {
  if (!$('#reader').open) return;
  if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { turn(1); ev.preventDefault(); }
  if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { turn(-1); ev.preventDefault(); }
}

/* ---------- Eventos do leitor ---------- */
$('#reader').addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  switch (el.dataset.act) {
    case 'r-close': $('#reader').close(); break;
    case 'r-prev': turn(-1); break;
    case 'r-next': turn(1); break;
    case 'r-toc': $('#r-toc').hidden = !$('#r-toc').hidden; break;
    case 'r-speak': if (A.on) stopAudio(); else startAudio(); break;
    case 'r-goto': {
      const it = R.toc && R.toc[Number(el.dataset.i)];
      $('#r-toc').hidden = true;
      if (it && R.view) R.view.goTo(it.href).catch(() => {});
      break;
    }
    case 'r-font':
      rset.font = Math.max(70, Math.min(220, rset.font + Number(el.dataset.d)));
      localStorage.setItem(SET_KEY, JSON.stringify(rset));
      applyTheme();
      break;
    case 'r-theme': {
      const order = Object.keys(THEMES);
      rset.theme = order[(order.indexOf(rset.theme) + 1) % order.length];
      localStorage.setItem(SET_KEY, JSON.stringify(rset));
      applyTheme();
      break;
    }
  }
});

$('#r-range').addEventListener('input', () => { R.dragging = true; $('#r-pct').textContent = Math.round($('#r-range').value / 10) + '%'; });
$('#r-range').addEventListener('change', () => {
  const f = Number($('#r-range').value) / 1000;
  R.dragging = false;
  if (R.kind === 'book' && R.view && R.view.goToFraction) R.view.goToFraction(f);
  if (R.kind === 'txt' && R.txt) R.txt.scrollTop = f * (R.txt.scrollHeight - R.txt.clientHeight);
});

$('#r-amode').addEventListener('change', () => { rset.amode = $('#r-amode').value; localStorage.setItem(SET_KEY, JSON.stringify(rset)); });
$('#r-rate').addEventListener('change', () => {
  rset.rate = Number($('#r-rate').value) || 1;
  localStorage.setItem(SET_KEY, JSON.stringify(rset));
  if (A.on) startAudio(); // recomeça a página já na nova velocidade
});
if ('speechSynthesis' in window) speechSynthesis.getVoices(); // pede a lista de vozes com antecedência
window.addEventListener('pagehide', () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); });

$('#reader').addEventListener('close', () => {
  const id = R.id;
  closeCurrent();
  saveShelf();
  R.id = null;
  if (id) refresh(id);
});
document.addEventListener('keydown', onKey);
document.addEventListener('visibilitychange', () => { if (document.hidden && R.id) saveShelf(); });
