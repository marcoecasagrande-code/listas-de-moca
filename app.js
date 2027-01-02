'use strict';

/* ========== Configuração ==========
   Opcional: cole aqui uma chave da Google Books API para não depender da cota gratuita compartilhada.
   Veja como criar no README (seção "Chave do Google Books"). Sem chave o app funciona e usa a Open Library quando o Google recusar. */
const GOOGLE_API_KEY = 'AIzaSyD8XlmZN2ednkISeS2LD7CtcJIWS8os1vw'; // restrita à Books API e ao site marcoecasagrande-code.github.io

// Chave do TMDB (catálogo de filmes, séries e doramas: busca, nota, elenco e onde assistir no Brasil)
const TMDB_KEY = '687312b252799674933c1283026cd22f';

/* ========== Utilitários ========== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href.replace(/^http:/, 'https:') : '';
  } catch { return ''; }
};
const stripHtml = (h) => {
  if (!h) return '';
  const withBreaks = String(h).replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
  const d = new DOMParser().parseFromString(withBreaks, 'text/html');
  return (d.body.textContent || '').trim();
};
// Limpa marcações Markdown que vêm nas sinopses da Open Library
const cleanText = (t) => stripHtml(t)
  .replace(/^\s*\[\d+\]:.*$/gm, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\(?\[([^\]]+)\]\[\d+\]\)?/g, '$1')
  .replace(/\*\*|__/g, '')
  .replace(/^\s*[-=_*]{3,}\s*$/gm, '')
  .replace(/\n{3,}/g, '\n\n').trim();
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const year = new Date().getFullYear();

async function getJSON(url, ms = 12000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2400);
}

function fmtPrice(p) {
  if (!p || p.amount == null) return '';
  try { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: p.currencyCode }).format(p.amount); }
  catch { return `${p.amount} ${p.currencyCode}`; }
}

/* ========== Estado ========== */
// As 4 seções do app. Cada uma tem a sua lista, por pessoa.
const WATCH = { want: 'Quero ver', reading: 'Assistindo', read: 'Já vi' };
const SECTIONS = {
  livros: { name: 'Livros', icon: '📚', one: 'livro', many: 'livros', shelf: 'Estante', status: { want: 'Desejo', reading: 'Lendo', read: 'Lido' },
    sub: 'biblioteca virtual', ph: 'Busque por título, autor, ISBN ou assunto…', goal: 'Meta de leitura', done: 'lidos' },
  series: { name: 'Séries', icon: '📺', one: 'série', many: 'séries', shelf: 'Séries', status: WATCH,
    sub: 'séries para ver', ph: 'Busque por nome da série, ator ou diretor…', goal: 'Meta de séries', done: 'vistas', tpl: 'Info/Televisão' },
  doramas: { name: 'Doramas', icon: '🌸', one: 'dorama', many: 'doramas', shelf: 'Doramas', status: WATCH,
    sub: 'doramas para ver', ph: 'Busque por nome do dorama, ator ou diretor…', goal: 'Meta de doramas', done: 'vistos', tpl: 'Info/Televisão' },
  filmes: { name: 'Filmes', icon: '🎬', one: 'filme', many: 'filmes', shelf: 'Filmes', status: WATCH,
    sub: 'filmes para ver', ph: 'Busque por nome do filme, ator ou diretor…', goal: 'Meta de filmes', done: 'vistos', tpl: 'Info/Filme' },
};
const SECTION_KEY = 'moema.secao';
let section = SECTIONS[localStorage.getItem(SECTION_KEY)] ? localStorage.getItem(SECTION_KEY) : 'livros';
let STATUS = SECTIONS[section].status;
const S = () => SECTIONS[section];
const isBooks = () => section === 'livros';

// Assuntos de séries, doramas e filmes (busca na Wikipédia em português)
const MEDIA_GENRES = {
  series: [
    ['⭐ Em alta', 'trending/tv/week'], ['Mais bem avaliadas', 'tv/top_rated'], ['Comédia', 'discover/tv?with_genres=35'], ['Drama', 'discover/tv?with_genres=18'],
    ['Crime', 'discover/tv?with_genres=80'], ['Mistério', 'discover/tv?with_genres=9648'], ['Ficção e fantasia', 'discover/tv?with_genres=10765'],
    ['Ação e aventura', 'discover/tv?with_genres=10759'], ['Animes e animações', 'discover/tv?with_genres=16'], ['Documentários', 'discover/tv?with_genres=99'],
    ['Brasileiras', 'discover/tv?with_origin_country=BR'],
  ],
  doramas: [
    ['⭐ Em alta', 'discover/tv?with_origin_country=KR'], ['Mais bem avaliados', 'discover/tv?with_origin_country=KR&sort_by=vote_average.desc&vote_count.gte=200'],
    ['Novos', 'discover/tv?with_origin_country=KR&first_air_date.gte=NEW'], ['Comédia', 'discover/tv?with_origin_country=KR&with_genres=35'],
    ['Mistério', 'discover/tv?with_origin_country=KR&with_genres=9648'], ['Fantasia', 'discover/tv?with_origin_country=KR&with_genres=10765'],
    ['Crime', 'discover/tv?with_origin_country=KR&with_genres=80'], ['Ação', 'discover/tv?with_origin_country=KR&with_genres=10759'],
    ['Chineses', 'discover/tv?with_origin_country=CN'], ['Japoneses', 'discover/tv?with_origin_country=JP'], ['Tailandeses', 'discover/tv?with_origin_country=TH'],
  ],
  filmes: [
    ['⭐ Em alta', 'trending/movie/week'], ['🎟️ Em cartaz nos cinemas', 'cartaz-bh'], ['Em breve', 'movie/upcoming'], ['Mais bem avaliados', 'movie/top_rated'],
    ['Ação', 'discover/movie?with_genres=28'], ['Comédia', 'discover/movie?with_genres=35'], ['Romance', 'discover/movie?with_genres=10749'],
    ['Drama', 'discover/movie?with_genres=18'], ['Terror', 'discover/movie?with_genres=27'], ['Suspense', 'discover/movie?with_genres=53'],
    ['Ficção científica', 'discover/movie?with_genres=878'], ['Animação', 'discover/movie?with_genres=16'], ['Família', 'discover/movie?with_genres=10751'],
    ['Documentários', 'discover/movie?with_genres=99'], ['Brasileiros', 'discover/movie?with_origin_country=BR'],
  ],
};
const GENRES = [
  ['⭐ Destaques', 'subject:fiction'],
  ['Literatura brasileira', 'literatura brasileira'],
  ['Romance', 'subject:romance'],
  ['Fantasia', 'subject:fantasy'],
  ['Ficção científica', 'subject:"science fiction"'],
  ['Suspense e mistério', 'subject:mystery'],
  ['Clássicos', 'subject:classics'],
  ['Autoajuda', 'subject:"self-help"'],
  ['Biografias', 'subject:biography'],
  ['História', 'subject:history'],
  ['Negócios', 'subject:business'],
  ['Infantojuvenil', 'subject:"juvenile fiction"'],
  ['Poesia', 'subject:poetry'],
];

// Cada pessoa tem a sua estante (para mudar os nomes, altere esta lista)
const PROFILES = ['Moema', 'Alice', 'Marco'];
const PROFILE_KEY = 'moema.perfil';
let profile = PROFILES.includes(localStorage.getItem(PROFILE_KEY)) ? localStorage.getItem(PROFILE_KEY) : PROFILES[0];
const storeKey = (s = section) => (s === 'livros' ? `moema.estante.v1.${profile}` : `moema.lista.v1.${s}.${profile}`);
const storeKeyFor = (p, s = section) => (s === 'livros' ? `moema.estante.v1.${p}` : `moema.lista.v1.${s}.${p}`);
const goalKey = () => (isBooks() ? `moema.meta.v1.${profile}` : `moema.meta.v1.${section}.${profile}`);
// No perfil da Alice, o assunto "Enem" mostra as sugestões de repertório para a redação (arquivo redacao-enem.json)
const ENEM_GENRE = ['🎓 Enem', 'redacao-enem'];
const genresNow = () => {
  const l = isBooks() ? GENRES : MEDIA_GENRES[section];
  return profile === 'Alice' && section !== 'doramas' ? [l[0], ENEM_GENRE, ...l.slice(1)] : l;
};
const fileKey = (id) => `${profile}|${id}`;
let shelf = loadJSON(storeKey(), {});
let goals = loadJSON(goalKey(), {});
const books = new Map(); // id -> livro
const search = { q: '', label: '', lang: 'pt', free: false, start: 0, total: 0, source: 'google', pop: false };
let shelfFilter = 'all';
let tagFilter = '';
let fmtFilter = '';
let lastSort = 'recent';
let subjFilter = '';
let fmtGroupEl = null;   // o grupo "Só o formato" só entra no seletor em Livros
// Assuntos (gêneros) dos itens da lista: séries e filmes guardados antes não traziam o gênero, então o app busca no TMDB e lembra neste aparelho
const GEN_KEY = 'moema.generos.v1';
const genCache = loadJSON(GEN_KEY, {});
const catsOf = (b) => (b.categories && b.categories.length ? b.categories : genCache[b.id] || []);
let genBusy = false;
async function fillGenres() {
  if (genBusy || isBooks() || !TMDB_KEY || Date.now() < tmdbDownUntil) return;
  const todo = Object.values(shelf).map((e) => e.book).filter((b) => b && b.tmdb && !(b.categories || []).length && !genCache[b.id]);
  if (!todo.length) return;
  genBusy = true; const sec = section, prof = profile;
  try {
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (todo.length) { const b = todo.shift(); try { const d = await tm(`${b.tmdb.type}/${b.tmdb.id}`); genCache[b.id] = (d.genres || []).map((g) => g.name); if (!genCache[b.id].length) genCache[b.id] = ['Sem assunto']; } catch { return; } }
    }));
  } finally { genBusy = false; }
  localStorage.setItem(GEN_KEY, JSON.stringify(genCache));
  if (sec === section && prof === profile && !$('#view-shelf').hidden) renderShelf();
}
// Sugestões de repertório para a redação do ENEM (perfil da Alice): servem de filtro "Enem" na lista
let enemList = null, enemAsked = false;
function isEnemEntry(e) {
  const b = e.book;
  if (b.enem || String(b.id).startsWith('enem:') || (e.tags || []).some((t) => norm(t).includes('enem'))) return true;
  return !!enemList && enemList.some((x) => x.secao === section && (titleMatch(b.title, x.titulo) || titleMatch(b.title, x.titulo.split(/\s+[–—:-]\s+/)[0])));
}
const FMT = { audio: '🎧 Audiolivro', ebook: '📱 E-book', fisico: '📖 Livro físico' };
const hasFmt = (e) => !!(e && e.book && !e.book.kind && e.status !== 'want');
let searchToken = 0;
let googleBlockedUntil = 0;

function loadJSON(key, def) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : def; }
  catch { return def; }
}
function paintCounts() {
  const v = Object.values(shelf);
  $('#shelfCount').textContent = v.length;
  const w = $('#wishCount'), r = $('#readCount');
  if (w) w.textContent = v.filter((e) => e.status === 'want').length;
  if (r) r.textContent = v.filter((e) => e.status === 'read').length;
  // A aba "Lendo" só aparece quando há algo em andamento
  const rt = $('#readingTab'), rc = $('#readingCount'), rn = v.filter((e) => e.status === 'reading').length;
  if (rc) rc.textContent = rn;
  if (rt) rt.hidden = !rn && shelfFilter !== 'reading';
}
function saveShelf() {
  localStorage.setItem(storeKey(), JSON.stringify(shelf));
  paintCounts();
}
Object.entries(shelf).forEach(([id, e]) => { if (e && e.book) books.set(id, e.book); else delete shelf[id]; });

/* ========== Fontes de dados ========== */
function fromGoogle(it) {
  const v = it.volumeInfo || {}, s = it.saleInfo || {}, a = it.accessInfo || {};
  const ids = v.industryIdentifiers || [];
  const isbn = (ids.find((x) => x.type === 'ISBN_13') || ids.find((x) => x.type === 'ISBN_10') || {}).identifier || '';
  const img = v.imageLinks || {};
  const cover = safeUrl(String(img.thumbnail || img.smallThumbnail || '').replace('&edge=curl', ''));
  const download = [], read = [], buy = [];
  if (a.epub && a.epub.isAvailable && a.epub.downloadLink) download.push({ label: 'EPUB grátis (Google Books)', url: a.epub.downloadLink });
  if (a.pdf && a.pdf.isAvailable && a.pdf.downloadLink) download.push({ label: 'PDF grátis (Google Books)', url: a.pdf.downloadLink });
  if (s.saleability === 'FREE' && s.buyLink) download.push({ label: 'Grátis no Google Play Livros', url: s.buyLink });
  if (s.saleability === 'FOR_SALE' && s.buyLink) buy.push({ label: 'Google Play Livros (e-book)', price: fmtPrice(s.retailPrice), url: s.buyLink });
  if (a.webReaderLink && a.viewability && a.viewability !== 'NO_PAGES') {
    read.push({ label: a.viewability === 'ALL_PAGES' ? 'Ler online (Google Books)' : 'Ver prévia (Google Books)', url: a.webReaderLink });
  }
  return {
    id: 'g:' + it.id, source: 'google',
    title: v.title || 'Sem título', subtitle: v.subtitle || '', authors: v.authors || [],
    year: String(v.publishedDate || '').slice(0, 4), publisher: v.publisher || '', pages: v.pageCount || 0,
    categories: v.categories || [], language: v.language || '', isbn,
    cover, coverLarge: cover ? cover + '&fife=w480-h720' : '',
    description: stripHtml(v.description), info: safeUrl(v.infoLink || ''),
    download, read, buy, enriched: false,
  };
}

const OL_LANG = { pt: 'por', en: 'eng', es: 'spa' };
function fromOL(d) {
  const want = OL_LANG[search.lang];
  const ed = ((d.editions && d.editions.docs) || [])[0];
  const edOk = !!(want && ed && (ed.language || []).includes(want));
  if (want && !edOk) return null; // sem edição no idioma pedido: fica de fora
  if (edOk) d = Object.assign({}, d, { title: ed.title || d.title, subtitle: ed.subtitle || '', cover_i: ed.cover_i || null,
    isbn: ed.isbn || [], ia: ed.ia || [], ebook_access: ed.ebook_access || 'no_ebook' });
  const ia = (d.ia || [])[0];
  const download = [], read = [];
  if (d.ebook_access === 'public' && ia) download.push({ label: 'Baixar grátis (Internet Archive)', url: `https://archive.org/details/${encodeURIComponent(ia)}` });
  else if (d.ebook_access === 'public') read.push({ label: 'Ler grátis (Open Library)', url: 'https://openlibrary.org' + d.key });
  else if (d.ebook_access === 'borrowable') read.push({ label: 'Emprestar grátis (Open Library)', url: 'https://openlibrary.org' + d.key });
  return {
    id: 'ol:' + d.key, source: 'openlibrary', olKey: d.key,
    title: d.title || 'Sem título', subtitle: d.subtitle || '', authors: d.author_name || [],
    year: d.first_publish_year ? String(d.first_publish_year) : '', publisher: '', pages: d.number_of_pages_median || 0,
    categories: (d.subject || []).slice(0, 4), language: edOk ? search.lang : '', isbn: (d.isbn || [])[0] || '',
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
    coverLarge: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '',
    description: '', info: 'https://openlibrary.org' + d.key,
    download, read, buy: [], enriched: false,
  };
}

async function googleSearch() {
  const p = new URLSearchParams({ q: search.q, maxResults: '24', startIndex: String(search.start), printType: 'books' });
  if (search.lang) p.set('langRestrict', search.lang);
  if (search.free) p.set('filter', 'free-ebooks');
  if (GOOGLE_API_KEY) p.set('key', GOOGLE_API_KEY);
  if (Date.now() < googleBlockedUntil) throw new Error('google bloqueado');
  let j;
  try { j = await getJSON('https://www.googleapis.com/books/v1/volumes?' + p); }
  catch (e) { googleBlockedUntil = Date.now() + 10 * 60 * 1000; throw e; } // evita repetir por 10 min
  // o Google trata o idioma só como preferência: aqui ficam apenas os livros realmente no idioma pedido
  const items = (j.items || []).map(fromGoogle).filter((b) => !search.lang || (b.language || '').toLowerCase().startsWith(search.lang));
  return { items, total: j.totalItems || 0, raw: (j.items || []).length };
}

async function olSearch() {
  let q = search.q;
  if (search.lang) q += ` language:${OL_LANG[search.lang]}`;
  if (search.free) q += ' ebook_access:public';
  const p = new URLSearchParams({
    q, limit: '24', offset: String(search.start),
    fields: 'key,title,subtitle,author_name,first_publish_year,cover_i,isbn,ia,ebook_access,subject,number_of_pages_median'
      + ',editions,editions.title,editions.subtitle,editions.language,editions.cover_i,editions.isbn,editions.ia,editions.ebook_access',
  });
  if (search.lang) p.set('lang', search.lang);
  const j = await getJSON('https://openlibrary.org/search.json?' + p, 15000);
  return { items: (j.docs || []).map(fromOL).filter(Boolean), total: j.numFound || 0, raw: (j.docs || []).length };
}

/* ---- Séries, doramas e filmes: TMDB (catálogo em português, nota, elenco e onde assistir no Brasil) ---- */
const tm = (path, params = {}) => getJSON('https://api.themoviedb.org/3/' + path + '?' + new URLSearchParams({ api_key: TMDB_KEY, language: 'pt-BR', ...params }), 7000);
let tmdbDownUntil = 0; // se o TMDB não responder (algumas redes bloqueiam), usa a Wikipédia por 10 minutos e tenta de novo depois
const COUNTRY = { KR: 'Coreia do Sul', CN: 'China', JP: 'Japão', TW: 'Taiwan', TH: 'Tailândia', HK: 'Hong Kong', BR: 'Brasil', US: 'EUA', GB: 'Reino Unido', ES: 'Espanha', FR: 'França', IT: 'Itália', DE: 'Alemanha', MX: 'México', AR: 'Argentina', CA: 'Canadá', AU: 'Austrália', IN: 'Índia', TR: 'Turquia', PT: 'Portugal' };
const ASIA = ['KR', 'CN', 'JP', 'TW', 'TH', 'HK'];
const isDorama = (r) => (r.origin_country || []).some((c) => ASIA.includes(c)) && !(r.genre_ids || []).includes(16);
function fromTmdb(r, type) {
  const title = r.title || r.name || 'Sem título';
  const orig = r.original_title || r.original_name || '';
  const yr = String(r.release_date || r.first_air_date || '').slice(0, 4);
  const cc = (r.origin_country || [])[0];
  return {
    id: `tm:${type}:${r.id}`, source: 'tmdb', kind: type === 'movie' ? 'movie' : 'show', tmdb: { type, id: r.id },
    title, subtitle: orig && norm(orig) !== norm(title) ? orig : '',
    authors: [[type === 'movie' ? 'Filme' : 'Série', yr, COUNTRY[cc] || ''].filter(Boolean).join(' · ')],
    year: yr, release: type === 'movie' ? String(r.release_date || '') : '', publisher: '', pages: 0, categories: [], language: '', isbn: '',
    cover: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : '',
    coverLarge: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : '',
    description: r.overview || '', tmdbRating: r.vote_count >= 5 ? r.vote_average : 0,
    info: `https://www.themoviedb.org/${type}/${r.id}`, download: [], read: [], buy: [], enriched: false,
  };
}
async function tmdbSearch() {
  const type = section === 'filmes' ? 'movie' : 'tv';
  const page = Math.floor(search.start / 20) + 1;
  if (search.pop) { // assuntos
    const [path, qs] = search.q.split('?');
    const extra = Object.fromEntries(new URLSearchParams((qs || '').replace('NEW', `${year - 1}-07-01`)));
    if (path.startsWith('discover')) {
      if (!extra.sort_by) extra.sort_by = 'popularity.desc';
      if (type === 'tv') extra.without_genres = extra.with_genres === '16' ? '10764,10767,10763' : (section === 'doramas' ? '16,10764,10767,10763,10762' : '10764,10767,10763');
    }
    const j = await tm(path, { page: String(page), region: 'BR', ...extra });
    const res = (j.results || []).filter((r) => r.poster_path);
    return { items: res.map((r) => fromTmdb(r, type)), total: Math.min(j.total_results || 0, 400), raw: (j.results || []).length };
  }
  const nq = norm(search.q);
  const [j, pj] = await Promise.all([
    tm('search/' + type, { query: search.q, page: String(page), include_adult: 'false' }),
    page === 1 ? tm('search/person', { query: search.q, include_adult: 'false' }).catch(() => null) : null,
  ]);
  let res = j.results || [];
  if (section === 'doramas') { const asia = res.filter(isDorama); if (asia.length) res = asia; }
  let people = [], title = '';
  const person = pj && (pj.results || []).find((p) => norm(p.name) === nq || (nq.length >= 5 && norm(p.name).includes(nq)));
  if (person) { // busca por ator ou diretor
    try {
      const c = await tm(`person/${person.id}/${type}_credits`);
      const seen = new Set();
      people = [...(c.cast || []), ...(c.crew || []).filter((x) => x.department === 'Directing' || x.job === 'Creator')]
        .filter((x) => x.poster_path && !seen.has(x.id) && seen.add(x.id))
        .filter((x) => type === 'movie' || !(x.genre_ids || []).some((g) => [10767, 10763, 10764].includes(g)))
        .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
      if (people.length) title = `${S().name} com ${person.name}`;
    } catch { /* segue só com os títulos */ }
  }
  const ids = new Set(people.map((x) => x.id));
  const items = [...people, ...res.filter((r) => !ids.has(r.id))].map((r) => fromTmdb(r, type));
  return { items, total: people.length ? search.start + (j.results || []).length : (j.total_results || 0), raw: (j.results || []).length, title };
}
// Assuntos equivalentes na fonte reserva (Wikipédia)
function wikiFallback() {
  if (!search.pop) return wikiSearch();
  const l = norm(search.label || '');
  const generic = /em alta|avaliad|cartaz|em breve|novos/.test(l);
  const country = { chineses: ['chinesa', /chines|taiwan/i], japoneses: ['japonesa', /japon/i], tailandeses: ['tailandesa', /tailand/i] }[l];
  const saved = { q: search.q, re: search.re };
  search.q = country ? country[0] : generic ? (section === 'doramas' ? 'sul-coreana' : '') : l.replace(/s$/, '');
  search.re = country ? country[1] : null;
  return wikiSearch().finally(() => Object.assign(search, saved));
}
// Filmes em cartaz nos cinemas de Belo Horizonte (arquivo cartaz-bh.json, montado a partir da programação da Ingresso.com)
async function cartazSearch() {
  const j = await getJSON('cartaz-bh.json', 12000);
  const when = j.updated ? new Date(j.updated + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  const items = search.start ? [] : (j.items || []).map((x) => ({
    id: 'ing:' + x.id, source: 'ingresso', kind: 'movie', title: x.title,
    subtitle: x.original && norm(x.original) !== norm(x.title) ? x.original : '',
    authors: [[x.presale && !x.playing ? 'Pré-venda' : 'Em cartaz em BH', x.genres[0] || '', x.age].filter(Boolean).join(' · ')],
    year: String(x.year || ''), publisher: '', pages: 0, categories: x.genres || [], language: '', isbn: '',
    cover: safeUrl(x.poster || ''), coverLarge: safeUrl(x.poster || ''), description: x.synopsis || '',
    runtime: x.duration || 0, cast: x.cast || [], directors: x.directors || [], ticket: safeUrl(x.url || ''),
    info: '', download: [], read: [], buy: [], enriched: true,
  }));
  return { items, total: items.length, raw: items.length, title: `🎟️ Em cartaz nos cinemas de ${j.city || 'BH'}${when ? ' · lista de ' + when : ''}` };
}
async function mediaSearch() {
  if (search.q === 'cartaz-bh') return cartazSearch();
  if (!TMDB_KEY || Date.now() < tmdbDownUntil) return wikiFallback();
  try { return await tmdbSearch(); } catch (e) {
    tmdbDownUntil = Date.now() + 10 * 60e3;
    toast('O catálogo TMDB não respondeu nesta rede. Usando a Wikipédia por enquanto.');
    return wikiFallback();
  }
}
async function enrichTmdb(b) {
  const { type, id } = b.tmdb;
  try {
    const d0 = await tm(`${type}/${id}`, { append_to_response: 'external_ids,watch/providers,credits' });
    if (d0.overview) b.description = d0.overview;
    else if (!b.description) {
      const en = await tm(`${type}/${id}`, { language: 'en-US' }).catch(() => null);
      if (en && en.overview) b.description = en.overview + '\n(Sinopse disponível só em inglês.)';
    }
    b.categories = (d0.genres || []).map((g) => g.name);
    b.runtime = d0.runtime || 0;
    b.seasons = d0.number_of_seasons || 0;
    b.episodes = d0.number_of_episodes || 0;
    const cr = d0.credits || {};
    b.directors = (type === 'movie' ? (cr.crew || []).filter((c) => c.job === 'Director') : (d0.created_by || [])).map((c) => c.name).slice(0, 4);
    b.cast = (cr.cast || []).slice(0, 8).map((c) => c.name);
    if (d0.vote_count >= 5) b.tmdbRating = d0.vote_average;
    const tt = d0.imdb_id || (d0.external_ids || {}).imdb_id;
    if (/^tt\d+$/.test(tt || '')) { b.imdbId = tt; b.imdbRating = await imdbRating(tt); }
    const br = ((d0['watch/providers'] || {}).results || {}).BR;
    const names = (k) => [...new Set(((br && br[k]) || []).map((p) => p.provider_name))];
    b.providers = br ? { link: safeUrl(br.link || ''), flatrate: names('flatrate'), free: [...names('free'), ...names('ads')], rent: names('rent'), buy: names('buy') } : null;
    b.provAt = Date.now();
    b.enriched = true;
  } catch { b.enriched = true; }
}
function providersHTML(b) {
  if (b.ticket) return `<div class="prov">
    <a class="link buy" href="${esc(b.ticket)}" target="_blank" rel="noopener noreferrer"><span>🎟️ Horários, salas e ingressos em BH (Ingresso.com)</span><i>↗</i></a>
    <a class="link" href="https://www.ingresso.com/minha-conta/meus-pedidos" target="_blank" rel="noopener noreferrer"><span>🎫 Meus ingressos (minha conta na Ingresso.com)</span><i>↗</i></a>
    <p class="muted small">Programação informada pela Ingresso.com. Confira horários e salas no link antes de sair de casa.</p></div>`;
  if (!b.tmdb) return '';
  if (!b.enriched) return '<p class="muted">Procurando onde está passando…</p>';
  const p = b.providers;
  const rows = p ? [['📺 Por assinatura', p.flatrate], ['🆓 Grátis', p.free], ['💳 Alugar', p.rent], ['🛒 Comprar', p.buy]].filter((r) => r[1] && r[1].length) : [];
  if (!rows.length) return '<p class="muted">Não encontrei este título em streaming no Brasil agora (pode estar só no cinema ou ainda não ter chegado).</p>';
  return `<div class="prov">${rows.map(([l, list]) => `<p><b>${l}:</b> ${list.map((n) => `<span>${esc(n)}</span>`).join('')}</p>`).join('')}
    ${p.link ? `<a class="link buy" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer"><span>Abrir as opções de onde assistir</span><i>↗</i></a>` : ''}
    <p class="muted small">Disponibilidade no Brasil informada pelo JustWatch, via TMDB${b.provAt ? ' · conferido em ' + new Date(b.provAt).toLocaleDateString('pt-BR') : ''}.</p></div>`;
}
function peopleHTML(b) {
  const row = (label, list) => (list && list.length ? `<p class="people"><span>${label}</span>${list.map((n) => `<button class="pill" data-act="person" data-n="${esc(n)}" title="Ver outros títulos com ${esc(n)}">${esc(n)}</button>`).join('')}</p>` : '');
  return row(b.kind === 'movie' ? 'Direção' : 'Criação', b.directors) + row('Elenco', b.cast);
}

/* ---- Fonte reserva: Wikipédia em português (título, cartaz e texto em português, sem chave) ---- */
const RE_NOT_SHOW = /programa|reality|telejornal|talk show|game show|luta livre|canal de|emissora|premia/i;
const RE_SHOW = /s[ée]rie|miniss[ée]rie|sitcom|drama|novela|dorama/i;
const RE_ASIA = /corean|japon|chines|taiwan|tailand/i;
const RE_FILM = /filme|longa|curta|anima[çc][ãa]o|document[áa]rio/i;
function mediaOk(desc, strict) {
  const t = desc || '';
  if (!t) return !strict;
  if (section === 'filmes') return RE_FILM.test(t);
  if (RE_NOT_SHOW.test(t)) return false;
  if (section === 'doramas') return (search.re || (search.pop ? /corean/i : RE_ASIA)).test(t) && !/anime|animad|musical|tokusatsu/i.test(t);
  return RE_SHOW.test(t) || !strict;
}
function fromWiki(p) {
  const desc = p.description || '';
  const paren = (p.title.match(/\(([^)]*)\)\s*$/) || [])[1] || '';
  const img = p.thumbnail ? safeUrl(p.thumbnail.source) : '';
  return {
    id: 'wp:' + p.pageid, source: 'wikipedia', kind: section === 'filmes' ? 'movie' : 'show', wikiId: p.pageid,
    wd: (p.pageprops && p.pageprops.wikibase_item) || '',
    title: p.title.replace(/\s*\([^)]*\)\s*$/, '') || p.title, subtitle: '',
    authors: desc ? [desc.charAt(0).toUpperCase() + desc.slice(1)] : [],
    year: ((desc + ' ' + paren).match(/\b(19|20)\d{2}\b/) || [''])[0], publisher: '', pages: 0,
    categories: [], language: '', isbn: '', cover: img, coverLarge: img,
    description: '', info: `https://pt.wikipedia.org/?curid=${p.pageid}`,
    download: [], read: [], buy: [], enriched: false,
  };
}
async function wikiSearch() {
  const p = {
    action: 'query', generator: 'search', gsrsearch: `${search.q} hastemplate:"${S().tpl}"`.trim(), gsrlimit: '50', gsroffset: String(search.start),
    gsrnamespace: '0', prop: 'pageimages|description|pageprops', ppprop: 'wikibase_item', pplimit: 'max', piprop: 'thumbnail', pithumbsize: '500', pilicense: 'any', pilimit: 'max', format: 'json', origin: '*',
  };
  if (search.pop) p.gsrsort = 'incoming_links_desc'; // assuntos: os mais conhecidos primeiro
  const j = await getJSON('https://pt.wikipedia.org/w/api.php?' + new URLSearchParams(p), 15000);
  const pages = j.query ? Object.values(j.query.pages).sort((a, b) => a.index - b.index) : [];
  let ok = pages.filter((x) => mediaOk(x.description, true));
  if (!ok.length && !search.pop) ok = pages.filter((x) => mediaOk(x.description, false) && (section !== 'doramas' || !x.description || RE_SHOW.test(x.description)));
  const items = ok.map(fromWiki);
  setTimeout(() => fillRatings(items), 50);
  return { items, total: search.start + pages.length + (j.continue ? 1 : 0), raw: pages.length };
}
// Busca de uma vez o código IMDb de cada resultado (Wikidata) e mostra a nota nos cartões
async function fillRatings(items) {
  const list = items.map((x) => books.get(x.id) || x).filter((b) => /^Q\d+$/.test(b.wd || '') && !b.imdbId);
  if (!list.length) return;
  try {
    const query = `SELECT ?i ?t WHERE { VALUES ?i { ${list.map((b) => 'wd:' + b.wd).join(' ')} } ?i wdt:P345 ?t }`;
    const j = await getJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(query), 15000);
    const map = new Map(j.results.bindings.map((r) => [r.i.value.split('/').pop(), r.t.value]));
    await Promise.all(list.map(async (b) => {
      const tt = map.get(b.wd);
      if (!/^tt\d+$/.test(tt || '')) return;
      b.imdbId = tt;
      b.imdbRating = await imdbRating(tt);
      if (b.imdbRating) $$(`#results .card[data-id="${CSS.escape(b.id)}"]`).forEach((c) => { c.outerHTML = cardHTML(b); });
    }));
  } catch { /* sem nota desta vez */ }
}
// Nota do IMDb: o app traz as notas oficiais (arquivo público do IMDb) em pedaços pequenos na pasta imdb/
const imdbShards = new Map();
async function imdbRating(tt) {
  const n = parseInt(String(tt).slice(2), 10);
  if (!n) return 0;
  const k = String(n % 1).padStart(2, '0');
  if (!imdbShards.has(k)) imdbShards.set(k, getJSON(`imdb/${k}.json`).catch(() => ({})));
  return (await imdbShards.get(k))[n] || 0;
}
async function enrichMedia(b) {
  if (!b.wikiId) { b.enriched = true; return; }
  try {
    const j = await getJSON('https://pt.wikipedia.org/w/api.php?' + new URLSearchParams({
      action: 'query', pageids: String(b.wikiId), prop: 'extracts|pageprops', ppprop: 'wikibase_item', exintro: '1', explaintext: '1', format: 'json', origin: '*' }));
    const pg = j.query && Object.values(j.query.pages)[0];
    if (pg && pg.extract) b.description = cleanText(pg.extract);
    const q = pg && pg.pageprops && pg.pageprops.wikibase_item;
    if (q && !b.imdbId) {
      const w = await getJSON('https://www.wikidata.org/w/api.php?' + new URLSearchParams({
        action: 'wbgetclaims', entity: q, property: 'P345', format: 'json', origin: '*' }));
      const c = (w.claims && w.claims.P345 || [])[0];
      const tt = c && c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
      if (/^tt\d+$/.test(tt || '')) { b.imdbId = tt; b.imdbRating = await imdbRating(tt); }
    }
  } catch { /* fica sem texto ou sem nota */ }
  b.enriched = true;
}
function watchLinks(b) {
  const t = encodeURIComponent(b.title);
  const list = [
    ...(b.imdbId ? [{ label: 'Página no IMDb (nota, elenco, trailer)', url: `https://www.imdb.com/title/${b.imdbId}/` }] : []),
    { label: 'JustWatch (mostra em qual streaming está)', url: `https://www.justwatch.com/br/busca?q=${t}` },
    { label: 'Netflix', url: `https://www.netflix.com/search?q=${t}` },
    { label: 'Prime Video', url: `https://www.primevideo.com/search?phrase=${t}` },
    { label: 'Globoplay', url: `https://globoplay.globo.com/busca/?q=${t}` },
    { label: 'Trailer no YouTube', url: `https://www.youtube.com/results?search_query=${encodeURIComponent('trailer ' + b.title + ' ' + (b.year || ''))}` },
    { label: 'Procurar “onde assistir” no Google', url: `https://www.google.com/search?q=${encodeURIComponent('onde assistir ' + b.title)}` },
  ];
  if (section === 'doramas') list.splice(1, 0, { label: 'Viki (doramas)', url: `https://www.viki.com/search?q=${t}` });
  return list;
}

const titleMatch = (a, b) => {
  const x = norm(a).slice(0, 30), y = norm(b).slice(0, 30);
  return !!x && !!y && (x.startsWith(y) || y.startsWith(x));
};
const surname = (name) => norm(name).split(' ').pop() || '';
const authorMatch = (list, name) => {
  const s = surname(name);
  return !s || (list || []).some((a) => norm(a.name || a).includes(s));
};

// Busca downloads gratuitos (Open Library / Internet Archive, Project Gutenberg) e descrição extra
async function enrich(b) {
  if (b.tmdb) return enrichTmdb(b);
  if (b.kind) return enrichMedia(b);
  const author = b.authors[0] || '';
  const tasks = [];
  let ptDesc = '';
  tasks.push((async () => {
    if (b.source === 'openlibrary') {
      if (!b.description && b.olKey) {
        const w = await getJSON(`https://openlibrary.org${b.olKey}.json`);
        const d = w.description;
        b.description = cleanText(typeof d === 'string' ? d : (d && d.value) || '');
      }
      return;
    }
    const p = new URLSearchParams({ title: b.title, limit: '3', fields: 'key,title,ia,ebook_access,cover_i' });
    if (author) p.set('author', author);
    const j = await getJSON('https://openlibrary.org/search.json?' + p);
    const d = (j.docs || []).find((x) => titleMatch(x.title, b.title));
    if (!d) return;
    const ia = (d.ia || [])[0];
    if (d.ebook_access === 'public' && ia) b.download.push({ label: 'Baixar grátis (Internet Archive)', url: `https://archive.org/details/${encodeURIComponent(ia)}` });
    else if (d.ebook_access === 'borrowable') b.read.push({ label: 'Emprestar grátis (Open Library)', url: 'https://openlibrary.org' + d.key });
    if (!b.cover && d.cover_i) {
      b.cover = `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg`;
      b.coverLarge = `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg`;
    }
  })());
  tasks.push((async () => {
    const term = `${b.title} ${author ? surname(author) : ''}`.trim();
    const j = await getJSON('https://gutendex.com/books?' + new URLSearchParams({ search: term }), 8000);
    const g = (j.results || []).find((x) => titleMatch(x.title, b.title) && authorMatch(x.authors, author));
    if (!g) return;
    const f = g.formats || {};
    const epub = f['application/epub+zip'];
    const htmlKey = Object.keys(f).find((k) => k.startsWith('text/html'));
    if (epub) b.download.push({ label: 'EPUB grátis (Project Gutenberg)', url: epub });
    else b.download.push({ label: 'Grátis no Project Gutenberg', url: `https://www.gutenberg.org/ebooks/${g.id}` });
    if (htmlKey) b.read.push({ label: 'Ler online (Project Gutenberg)', url: f[htmlKey] });
  })());
  // Apple Books: link direto, preço, e sinopse/capa quando faltarem
  tasks.push((async () => {
    const j = await getJSON('https://itunes.apple.com/search?' + new URLSearchParams({ term: `${b.title} ${author}`.trim(), entity: 'ebook', country: 'br', limit: '5' }), 8000);
    const hit = (j.results || []).find((x) => titleMatch(x.trackName, b.title));
    if (!hit || !hit.trackViewUrl) return;
    if (hit.price === 0) b.read.push({ label: 'Grátis no Apple Books (iPhone, iPad, Mac)', url: hit.trackViewUrl });
    else b.buy.unshift({ label: 'Apple Books (e-book)', price: hit.formattedPrice || '', url: hit.trackViewUrl });
    if (hit.description) ptDesc = cleanText(hit.description);
    if (!b.cover && hit.artworkUrl100) {
      b.cover = safeUrl(hit.artworkUrl100);
      b.coverLarge = safeUrl(hit.artworkUrl100.replace('100x100', '600x600'));
    }
  })());
  await Promise.allSettled(tasks);
  if (ptDesc && (!b.description || (b.source === 'openlibrary' && b.language === 'pt'))) b.description = ptDesc;
  b.enriched = true;
}

function storeLinks(b) {
  const who = (b.authors[0] || '').trim();
  const byIsbn = encodeURIComponent(b.isbn || `${b.title} ${who}`.trim());
  const byText = encodeURIComponent(`${b.title} ${who}`.trim());
  return [
    { label: 'Amazon Brasil (livro físico)', url: `https://www.amazon.com.br/s?k=${byIsbn}&i=stripbooks` },
    { label: 'Amazon Kindle (e-book)', url: `https://www.amazon.com.br/s?k=${byText}&i=digital-text` },
    { label: 'Google Play Livros', url: `https://play.google.com/store/search?q=${byText}&c=books` },
    { label: 'Skeelo (abrir a loja)', url: 'https://skeelo.app/' },
    { label: 'Estante Virtual (novos e usados)', url: `https://www.estantevirtual.com.br/busca?q=${byText}` },
    { label: 'Comparar preços (Google Shopping)', url: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent('livro ' + b.title + ' ' + who)}` },
  ];
}

/* ========== Renderização ========== */
function phHTML(b) {
  return `<div class="cover ph" style="--h:${hash(b.title) % 360}"><span>${esc(b.title)}</span><small>${esc(b.authors[0] || '')}</small></div>`;
}
function coverHTML(b, large = false) {
  const src = large ? (b.coverLarge || b.cover) : b.cover;
  if (!src) return phHTML(b);
  const fb = large && b.coverLarge && b.cover ? b.cover : '';
  return `<img class="cover" src="${esc(src)}" data-fallback="${esc(fb)}" alt="Capa de ${esc(b.title)}" loading="lazy">`;
}

function progressOf(e) {
  if (!e) return 0;
  if (e.status === 'read') return 100;
  if (e.status !== 'reading' || !e.book.pages || !e.page) return 0;
  return Math.min(100, Math.round((e.page / e.book.pages) * 100));
}

// Data de estreia (filmes que ainda vão estrear ou estrearam há poucos dias): "15/01/2027"
function releaseLabel(b) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((b && b.release) || '');
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (d.getTime() < Date.now() - 7 * 864e5) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}
function cardHTML(b) {
  const e = shelf[b.id];
  const prog = e && e.status === 'reading' ? progressOf(e) : -1;
  return `<article class="card" data-id="${esc(b.id)}">
    <button class="cover-btn" data-act="open" aria-label="Ver detalhes de ${esc(b.title)}">
      ${coverHTML(b)}
      ${e ? `<span class="badge st-${e.status}">${STATUS[e.status]}</span>` : ''}
      ${hasFmt(e) && FMT[e.fmt] ? `<span class="badge fmt">${FMT[e.fmt]}</span>` : ''}
      ${b.enem ? `<span class="enem-tag">ENEM${b.enem.redacao ? ' · redação ' + esc(b.enem.redacao) : ''}</span>` : ''}
    </button>
    ${prog >= 0 ? `<div class="bar" title="${prog}% lido"><i style="width:${prog}%"></i></div>` : ''}
    <div class="meta">
      <h3 data-act="open">${esc(b.title)}</h3>
      <p>${esc(b.authors.join(', ') || (b.kind ? '' : 'Autor desconhecido'))}</p>
      ${b.enem && b.enem.tema ? `<p class="rel-sm">✍️ ${esc(b.enem.tema)}</p>` : ''}
      ${releaseLabel(b) ? `<p class="rel-sm">📅 Estreia ${releaseLabel(b)}</p>` : ''}
      ${b.imdbRating ? `<p class="imdb-sm">IMDb ${esc(b.imdbRating.toFixed(1).replace('.', ','))}</p>`
        : b.tmdbRating ? `<p class="imdb-sm tm">TMDB ${esc(b.tmdbRating.toFixed(1).replace('.', ','))}</p>` : ''}
      ${e && e.rating ? `<p class="stars-sm" aria-label="Nota ${e.rating}">${'★'.repeat(e.rating)}${'☆'.repeat(5 - e.rating)}</p>` : ''}
    </div>
    <button class="btn small ${e ? 'ghost' : ''}" data-act="${e ? 'open' : 'want'}">${e ? (b.kind ? '✓ Na lista' : '✓ Na estante') : '+ ' + STATUS.want}</button>
  </article>`;
}

function skeletons(n = 12) {
  return Array.from({ length: n }, () => '<div class="card sk"><div class="cover"></div><div class="l"></div><div class="l s"></div></div>').join('');
}

function setStatusMsg(msg) { $('#status').textContent = msg; }

function renderGenres() {
  $('#genres').innerHTML = `<label class="genre-pick"><span>Assunto</span><select id="genreSel" aria-label="Escolher assunto">${genresNow().map((g, i) => `<option value="${i}">${esc(g[0])}</option>`).join('')}</select></label>`;
}

/* ========== Busca ========== */
// Com idioma escolhido, junta Google Books (edições no idioma, com preço) e Open Library (edições no idioma);
// sem idioma, usa o Google e só recorre à Open Library se ele falhar.
async function enemItem(it) {
  const kind = it.secao === 'livros' ? undefined : (it.secao === 'filmes' ? 'movie' : 'show');
  let b = null;
  try {
    if (!kind) {
      const p = new URLSearchParams({ q: `intitle:${it.titulo} inauthor:${it.autor || ''}`, maxResults: '5', langRestrict: 'pt' });
      if (GOOGLE_API_KEY) p.set('key', GOOGLE_API_KEY);
      const j = await getJSON('https://www.googleapis.com/books/v1/volumes?' + p, 10000);
      const v = (j.items || []).filter((x) => titleMatch((x.volumeInfo || {}).title || '', it.titulo));
      const hit = v.find((x) => ((x.volumeInfo || {}).imageLinks || {}).thumbnail) || v[0];
      if (hit) b = fromGoogle(hit);
    } else if (TMDB_KEY && Date.now() >= tmdbDownUntil) {
      const type = kind === 'movie' ? 'movie' : 'tv';
      const curto = it.titulo.split(/\s+[–—:-]\s+/)[0], ano = (r) => String(r.release_date || r.first_air_date || '').slice(0, 4);
      let res = (await tm('search/' + type, { query: it.titulo, include_adult: 'false' })).results || [];
      if (!res.length && curto !== it.titulo) res = (await tm('search/' + type, { query: curto, include_adult: 'false' })).results || [];
      const bate = (t) => titleMatch(t, it.titulo) || titleMatch(t, curto) || norm(t).startsWith(norm(curto));
      const ok = res.filter((r) => bate(r.title || r.name || '') || bate(r.original_title || r.original_name || ''));
      const hit = ok.find((r) => it.ano && ano(r) === String(it.ano)) || ok[0];
      if (hit) b = fromTmdb(hit, type);
    }
  } catch {}
  if (!b) b = { id: 'enem:' + it.key, source: 'manual', kind, title: it.titulo, subtitle: '', authors: it.autor ? [it.autor] : [],
    year: it.ano || '', publisher: '', pages: 0, categories: [], language: 'pt', isbn: '', cover: '', coverLarge: '',
    description: '', info: '', download: [], read: [], buy: [], enriched: false };
  b.enem = { redacao: it.redacao || '', tema: it.tema || '' };
  return b;
}
async function enemSearch() {
  if (search.start) return { items: [], total: 0, raw: 0 };
  const j = await getJSON('redacao-enem.json', 12000);
  const items = await Promise.all((j.items || []).filter((x) => x.secao === section).map(enemItem));
  return { items, total: items.length, raw: items.length, title: '🎓 Repertório para a redação do ENEM' };
}
async function fetchPage() {
  if (search.q === 'redacao-enem') return enemSearch().catch(() => null);
  if (!isBooks()) return mediaSearch().catch(() => null);
  const g = search.source !== 'openlibrary' ? googleSearch().catch(() => null) : Promise.resolve(null);
  if (!search.lang) {
    const r = await g;
    if (r) return r;
    search.source = 'openlibrary';
    return olSearch().catch(() => null);
  }
  const [gr, or] = await Promise.all([g, olSearch().catch(() => null)]);
  if (!gr && !or) return null;
  const seen = new Set();
  const items = [...(gr ? gr.items : []), ...(or ? or.items : [])].filter((b) => {
    const k = norm(b.title).slice(0, 40) + '|' + surname(b.authors[0] || '');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { items, total: Math.max(gr ? gr.total : 0, or ? or.total : 0), raw: Math.max(gr ? gr.raw : 0, or ? or.raw : 0) };
}

async function runSearch(reset = true) {
  const token = ++searchToken;
  const grid = $('#results');
  if (reset) {
    search.start = 0;
    search.source = 'google';
    grid.innerHTML = skeletons();
    $('#resultsTitle').textContent = search.label;
  }
  setStatusMsg(reset ? '' : 'Carregando…');
  $('#moreBtn').hidden = true;

  const res = await fetchPage();
  if (token !== searchToken) return;
  if (reset) grid.innerHTML = '';
  if (res && res.title && reset) $('#resultsTitle').textContent = res.title;
  if (!res) { setStatusMsg('Não foi possível buscar agora. Verifique sua conexão e tente de novo.'); return; }

  const fresh = res.items.filter((b) => !grid.querySelector(`[data-id="${CSS.escape(b.id)}"]`));
  fresh.forEach((b) => { if (!shelf[b.id]) books.set(b.id, b); else if (shelf[b.id].book) { if (b.release) shelf[b.id].book.release = b.release; if (b.enem) shelf[b.id].book.enem = b.enem; } }); // quem já está na lista também ganha a data de estreia
  grid.insertAdjacentHTML('beforeend', fresh.map((b) => cardHTML(books.get(b.id))).join(''));
  search.start += res.raw != null ? res.raw : res.items.length;
  search.total = res.total;
  setStatusMsg(grid.children.length ? '' : (isBooks() ? 'Nenhum livro encontrado. Tente outras palavras ou "Todos os idiomas".' : `Nada encontrado em ${S().name}. Tente o nome original ou outras palavras.`));
  $('#moreBtn').hidden = !((res.raw || res.items.length) > 0 && search.start < res.total);
}

function startSearch(q, label, free, pop = false, re = null, user = false) {
  search.user = user; // busca digitada (o Voltar retorna aos assuntos)
  if (user && !(history.state && history.state.nav === 'search')) pushNav('search');
  search.pop = pop;
  search.re = re;
  search.q = q;
  search.label = label;
  search.free = free;
  $('#freeOnly').checked = free;
  runSearch(true);
}

/* ========== Estante ========== */
function addOrUpdate(id, status) {
  const b = books.get(id);
  if (!b) return;
  const now = Date.now();
  const e = shelf[id];
  if (e) {
    e.status = status;
    e.updatedAt = now;
    if (status === 'reading' && !e.startedAt) e.startedAt = now;
    if (status === 'read') e.finishedAt = e.finishedAt || now;
    else delete e.finishedAt;
  } else {
    shelf[id] = { book: b, status, rating: 0, notes: '', tags: [], page: 0, addedAt: now, updatedAt: now };
    if (status === 'reading') shelf[id].startedAt = now;
    if (status === 'read') shelf[id].finishedAt = now;
    if (!isBooks()) mergeDupes(shelf); // já estava na lista por outra fonte: une em vez de duplicar
  }
  saveShelf();
  refresh(id);
  toast(`“${b.title}” → ${STATUS[status]}`);
}

function removeBook(id) {
  const e = shelf[id];
  if (!e) return;
  delete shelf[id];
  saveShelf();
  refresh(id);
  toast(`“${e.book.title}” removido`);
}

// Na aba Wishlist, o campo de busca também procura na biblioteca e mostra os resultados abaixo
let wishToken = 0, wishTimer = null;
async function wishSearch() {
  const box = $('#wishResults');
  if (!box) return;
  const q = $('#shelfSearch').value.trim();
  if (shelfFilter !== 'want' || q.length < 3) { wishToken++; box.hidden = true; box.innerHTML = ''; return; }
  const token = ++wishToken;
  const head = `<h2 class="wish-h">Na biblioteca: “${esc(q)}”</h2>`;
  box.hidden = false;
  box.innerHTML = `${head}<div class="grid">${skeletons(6)}</div>`;
  const keep = { ...search };
  Object.assign(search, { q, label: q, free: false, pop: false, re: null, start: 0, source: 'google', user: false });
  let res = null;
  try { res = await fetchPage(); } catch { res = null; }
  Object.keys(search).forEach((k) => { delete search[k]; });
  Object.assign(search, keep);
  if (token !== wishToken) return;
  const items = res ? res.items.slice(0, 18) : [];
  items.forEach((b) => { if (!shelf[b.id]) books.set(b.id, b); else if (b.release && shelf[b.id].book) shelf[b.id].book.release = b.release; });
  box.innerHTML = head + (items.length
    ? `<div class="grid">${items.map((b) => cardHTML(books.get(b.id))).join('')}</div>`
    : `<p class="status">${res ? 'Nada encontrado na biblioteca com essas palavras.' : 'Não foi possível buscar agora. Verifique sua conexão e tente de novo.'}</p>`);
}
function wishSearchSoon() { clearTimeout(wishTimer); wishTimer = setTimeout(wishSearch, 600); }

function refresh(id) {
  $$(`#results .card[data-id="${CSS.escape(id)}"], #wishResults .card[data-id="${CSS.escape(id)}"]`).forEach((c) => {
    const b = books.get(id);
    if (b) c.outerHTML = cardHTML(b);
  });
  if (!$('#view-shelf').hidden) renderShelf();
  if ($('#detail').open && $('#detail').dataset.id === id) renderDetailShelf(id);
}

function renderGoal() {
  const target = goals[year] || 0;
  const done = Object.values(shelf).filter((e) => e.status === 'read' && e.finishedAt && new Date(e.finishedAt).getFullYear() === year).length;
  const pct = target ? Math.min(100, Math.round((done / target) * 100)) : 0;
  $('#goalPanel').innerHTML = `
    <div class="goal-ring" style="--p:${pct}"><span>${target ? pct + '%' : '—'}</span></div>
    <div class="goal-info">
      <strong>${S().goal} ${year} · ${esc(profile)}</strong>
      <p>${target ? `${done} de ${target} ${S().many} ${S().done}` : `${done} ${S().done} este ano. Defina uma meta!`}</p>
      <label>Meta: <input id="goalInput" type="number" min="0" max="999" value="${target || ''}" placeholder="ex.: 12"> ${S().many}</label>
    </div>
    <div class="goal-stats">
      <div><b>${Object.values(shelf).filter((e) => e.status === 'want').length}</b><span>${STATUS.want}</span></div>
      <div><b>${Object.values(shelf).filter((e) => e.status === 'reading').length}</b><span>${STATUS.reading}</span></div>
      <div><b>${Object.values(shelf).filter((e) => e.status === 'read').length}</b><span>${STATUS.read}</span></div>
    </div>`;
}

function paintTabs() {
  const v = $('#view-shelf').hidden ? 'discover' : 'shelf';
  const f = ['want', 'reading', 'read'].includes(shelfFilter) ? shelfFilter : 'all';
  $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.view === v && (v !== 'shelf' || (t.dataset.f || 'all') === f)));
  paintCounts();
  if ($('#home').hidden) saveScreen(false);
  $('#goalPanel').hidden = shelfFilter !== 'read'; // a meta só aparece na aba Lidos / Vistos
}
function renderShelf() {
  renderGoal();
  paintTabs();
  const entries = Object.entries(shelf);
  $('#continueRow').innerHTML = '';
  const counts = { all: entries.length, want: 0, reading: 0, read: 0 };
  entries.forEach(([, e]) => { counts[e.status]++; });
  $('#shelfFilters').innerHTML = [['all', 'Todos'], ...Object.entries(STATUS)]
    .map(([k, v]) => `<button class="chip ${shelfFilter === k ? 'on' : ''}" data-act="shelf-filter" data-f="${k}">${v} <span>${counts[k]}</span></button>`).join('');

  // A linha de etiquetas saiu da tela; as etiquetas continuam guardadas em cada item e valem na busca.
  tagFilter = '';
  $('#tagFilters').innerHTML = '';

  // Formato (audiolivro, e-book, físico) fica dentro do mesmo seletor da ordenação
  if (isBooks() && fmtGroupEl && !$('#fmtGroup')) $('#shelfSort').insertBefore(fmtGroupEl, $('#subjGroup'));
  const sel = $('#shelfSort'), grp = $('#fmtGroup');
  const fe = isBooks() ? entries.filter(([, e]) => hasFmt(e)) : [];
  if (grp) {
    grp.hidden = grp.disabled = !isBooks();
    const fc = { audio: 0, ebook: 0, fisico: 0, none: 0 };
    fe.forEach(([, e]) => { fc[FMT[e.fmt] ? e.fmt : 'none']++; });
    [...grp.children].forEach((o) => { const k = o.value.slice(4); o.textContent = `${FMT[k] || 'Sem formato'} (${fc[k]})`; });
  }
  // Fora de Livros, o grupo de formatos sai do seletor (alguns celulares mostram as opções mesmo escondidas)
  if (grp && !isBooks()) { fmtGroupEl = grp; grp.remove(); }
  // Assuntos dos itens da lista, no mesmo seletor
  const sg = $('#subjGroup'), cur = sel.value;
  if (sg) {
    const inTab = entries.filter(([, e]) => shelfFilter === 'all' || e.status === shelfFilter);
    const cnt = {};
    inTab.forEach(([, e]) => catsOf(e.book).forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; }));
    const enemOn = profile === 'Alice' && section !== 'doramas';
    if (enemOn && !enemAsked) { enemAsked = true; getJSON('redacao-enem.json', 12000).then((j) => { enemList = j.items || []; if (!$('#view-shelf').hidden) renderShelf(); }).catch(() => {}); }
    const ops = Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt')).slice(0, 20)
      .map(([c, n]) => `<option value="subj:${esc(c)}">${esc(c)} (${n})</option>`);
    if (enemOn) ops.unshift(`<option value="subj:__enem">🎓 Enem (${inTab.filter(([, e]) => isEnemEntry(e)).length})</option>`);
    sg.innerHTML = ops.join('');
    sg.hidden = sg.disabled = !ops.length;
    if (cur.startsWith('subj:')) { sel.value = cur; if (sel.value !== cur) sel.value = lastSort; }
  }
  if (sel.value.startsWith('fmt:') && !isBooks()) sel.value = lastSort;
  fmtFilter = ''; subjFilter = '';
  if (sel.value.startsWith('fmt:')) fmtFilter = sel.value.slice(4);
  else if (sel.value.startsWith('subj:')) subjFilter = sel.value.slice(5);
  else lastSort = sel.value || lastSort;
  if (!isBooks()) fillGenres();

  const wishMode = shelfFilter === 'want';
  $('#shelfSearch').placeholder = wishMode ? `Buscar ${S().many} na biblioteca…` : `Filtrar ${S().many}…`;
  const wbox = $('#wishResults');
  if (wbox && !wishMode && !wbox.hidden) { wishToken++; wbox.hidden = true; wbox.innerHTML = ''; }

  const q = norm($('#shelfSearch').value);
  const sort = lastSort;
  let list = entries
    .filter(([, e]) => shelfFilter === 'all' || e.status === shelfFilter)
    .filter(([, e]) => !tagFilter || (e.tags || []).includes(tagFilter))
    .filter(([, e]) => !fmtFilter || (hasFmt(e) && (fmtFilter === 'none' ? !FMT[e.fmt] : e.fmt === fmtFilter)))
    .filter(([, e]) => !subjFilter || (subjFilter === '__enem' ? isEnemEntry(e) : catsOf(e.book).includes(subjFilter)))
    .filter(([, e]) => !q || norm(`${e.book.title} ${e.book.authors.join(' ')} ${(e.tags || []).join(' ')}`).includes(q));
  const cmp = {
    recent: (a, b) => b[1].updatedAt - a[1].updatedAt,
    title: (a, b) => a[1].book.title.localeCompare(b[1].book.title, 'pt'),
    author: (a, b) => (a[1].book.authors[0] || '').localeCompare(b[1].book.authors[0] || '', 'pt'),
    rating: (a, b) => (b[1].rating || 0) - (a[1].rating || 0),
  }[sort];
  list.sort(cmp);
  $('#shelfGrid').innerHTML = list.map(([, e]) => cardHTML(e.book)).join('');
  const empty = $('#shelfEmpty');
  empty.hidden = list.length > 0 || (wishMode && q.length >= 3);
  empty.textContent = wishMode && q ? `Nada na wishlist de ${profile} com essas palavras.` : entries.length
    ? 'Nada com esse filtro.'
    : `A lista de ${S().many} de ${profile} está vazia. Vá em “Biblioteca”, encontre ${S().many} e toque em “+ ${STATUS.want}”.`;
}

/* ========== Estantes por pessoa ========== */
const photoKey = (p) => `moema.foto.${p}`;
function avatarHTML(p) {
  const src = localStorage.getItem(photoKey(p)) || '';
  return src.startsWith('data:image/') ? `<i><img src="${esc(src)}" alt=""></i>` : `<i>${esc(p[0])}</i>`;
}
function renderProfiles() {
  $('#profiles').innerHTML = PROFILES.map((p) =>
    `<button class="profile ${p === profile ? 'on' : ''}" data-act="profile" data-p="${esc(p)}" title="Listas de ${esc(p)} (segure 3 segundos no círculo para colocar uma foto)">${avatarHTML(p)}${esc(p)}</button>`).join('');
  $('#shelfLabel').textContent = `${S().shelf} de ${profile}`;
  const rl = $('#readLabel');
  if (rl) rl.textContent = isBooks() ? 'Lidos' : 'Vistos';
  const gl = $('#readingLabel');
  if (gl) gl.textContent = STATUS.reading;
  paintCounts();
}

function loadShelf() {
  shelf = loadJSON(storeKey(), {});
  goals = loadJSON(goalKey(), {});
  Object.entries(shelf).forEach(([id, e]) => { if (e && e.book) books.set(id, e.book); else delete shelf[id]; });
  shelfFilter = 'all';
  tagFilter = '';
  fmtFilter = '';
  const ss = document.querySelector('#shelfSort');
  if (ss && (ss.value.startsWith('fmt:') || ss.value.startsWith('subj:'))) ss.value = lastSort;
  saveShelf();
}

/* ========== Abertura e seções ========== */
function applySection(s, quiet) {
  if (!SECTIONS[s]) return;
  $$('dialog[open]').forEach((d) => d.close());
  section = s;
  STATUS = S().status;
  localStorage.setItem(SECTION_KEY, s);
  document.body.dataset.section = s;
  loadShelf();
  renderProfiles();
  $('#brandSub').textContent = `${S().icon} ${S().name}`;
  $('#q').placeholder = S().ph;
  $('#q').value = '';
  $('#pickBtn').textContent = `🎲 Escolher próximo ${S().one}`;
  $('#importListBtn').textContent = isBooks() ? '📋 Importar lista de títulos (Kindle, Apple Books…)' : `📋 Importar lista de ${S().many}`;
  $('#shelfSearch').placeholder = `Filtrar ${S().many}…`;
  renderGenres();
  const g = genresNow()[0];
  startSearch(g[1], g[0], false, !isBooks());
  showView('discover');
  if (!quiet) toast(`${S().icon} ${S().name}`);
}

function renderHome() {
  $('#homeCards').innerHTML = Object.entries(SECTIONS).map(([k, v], i) => {
    const n = Object.keys(loadJSON(storeKey(k), {})).length;
    return `<button class="home-card hc-${k}" style="--i:${i}" data-act="section" data-s="${k}">
      <span class="hc-icon">${v.icon}</span><strong>${v.name}</strong></button>`;
  }).join('') + [['receitas', '🍳', 'Receitas'], ['drinks', '🍹', 'Drinks'], ['metas', '🎯', 'Metas']].map(([k, ic, nm], i) =>
    `<button class="home-card hc-${k}" style="--i:${i + 4}" data-act="area" data-a="${k}"><span class="hc-icon">${ic}</span><strong>${nm}</strong></button>`).join('')
    + '<button class="home-card hc-medicamentos" style="--i:7" data-act="area" data-a="medicamentos"><strong>Medicamentos</strong></button>';
}
// Lembra a tela aberta para um recarregamento (ex.: puxar a página para baixo) voltar ao mesmo lugar
let screenReady = false;
let area = '', pendingArea = ''; // área fora das listas (Receitas, Metas): ver extras.js
function saveScreen(home) {
  if (!screenReady) return;
  try { sessionStorage.setItem('moema.tela', JSON.stringify({ home: !!home, area: home ? '' : (area || pendingArea), view: $('#view-shelf').hidden ? 'discover' : 'shelf', f: shelfFilter })); } catch { /* sem sessionStorage */ }
}
function showHome() {
  $$('dialog[open]').forEach((d) => d.close());
  if (area && typeof closeArea === 'function') closeArea();
  saveScreen(true);
  renderHome();
  const h = $('#home');
  h.hidden = false;
  h.classList.remove('leaving');
  h.classList.remove('play');
  void h.offsetWidth; // reinicia a animação
  h.classList.add('play');
}
function leaveHome(s) {
  const h = $('#home');
  if (!h.hidden) pushNav('section');
  if (s !== section) applySection(s, true); else showView('discover');
  h.classList.add('leaving');
  saveScreen(false);
  setTimeout(() => { h.hidden = true; h.classList.remove('leaving'); }, 480);
}

function switchProfile(p) {
  if (!PROFILES.includes(p) || p === profile) return;
  $$('dialog[open]').forEach((d) => d.close());
  profile = p;
  localStorage.setItem(PROFILE_KEY, p);
  loadShelf();
  renderProfiles();
  const eraEnem = search.q === 'redacao-enem';
  renderGenres();
  if (eraEnem && p !== 'Alice') { const g = genresNow()[0]; startSearch(g[1], g[0], false, !isBooks()); }
  $$('#results .card:not(.sk)').forEach((c) => { const b = books.get(c.dataset.id); if (b) c.outerHTML = cardHTML(b); });
  if (!$('#view-shelf').hidden) renderShelf();
  toast(`${S().shelf} de ${p}`);
}

// Foto da pessoa: segurar o botão por 3 segundos e soltar abre a escolha da foto
let hold = null;
let photoTarget = '';
function cancelHold() {
  if (!hold) return;
  clearTimeout(hold.t);
  hold.btn.classList.remove('holding', 'armed');
  hold = null;
}
$('#profiles').addEventListener('pointerdown', (ev) => {
  const btn = ev.target.closest('.profile');
  if (!btn) return;
  cancelHold();
  btn.classList.add('holding');
  const h = { btn, p: btn.dataset.p, armed: false, x: ev.clientX, y: ev.clientY };
  h.t = setTimeout(() => {
    h.armed = true;
    btn.classList.add('armed');
    if (navigator.vibrate) navigator.vibrate(40);
    toast(`Solte para escolher a foto de ${h.p}`);
  }, 3000);
  hold = h;
});
// Foto: no celular pergunta se vem da galeria ou da câmera
function photoSource(inp) {
  if (!matchMedia('(pointer: coarse)').matches) { inp.removeAttribute('capture'); inp.click(); return; }
  let d = document.getElementById('srcDlg');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'srcDlg'; d.className = 'modal src-dlg';
    document.body.appendChild(d);
    d.addEventListener('click', (ev) => {
      if (ev.target === d) { d.close(); return; }
      const b = ev.target.closest('[data-src]');
      if (!b) return;
      const i = d._inp, s = b.dataset.src;
      d.close();
      if (s === 'cam') i.setAttribute('capture', 'environment');
      else if (s === 'gal') i.removeAttribute('capture');
      else return;
      i.click();
    });
  }
  d._inp = inp;
  d.innerHTML = '<div class="x-box src-box"><h2>De onde vem a foto?</h2><div class="src-btns"><button class="btn primary" data-src="gal">🖼️ Escolher da galeria</button><button class="btn primary" data-src="cam">📷 Tirar foto agora</button></div><div class="pick-actions"><button class="btn" data-src="no">Cancelar</button></div></div>';
  d.showModal();
}
$('#profiles').addEventListener('pointermove', (ev) => {
  if (hold && Math.hypot(ev.clientX - hold.x, ev.clientY - hold.y) > 14) cancelHold();
});
$('#profiles').addEventListener('pointerup', () => {
  if (hold && hold.armed) { photoTarget = hold.p; cancelHold(); photoSource($('#photoInput')); }
  else cancelHold();
});
$('#profiles').addEventListener('pointercancel', cancelHold);
$('#profiles').addEventListener('pointerleave', cancelHold);
$('#profiles').addEventListener('contextmenu', (ev) => ev.preventDefault());
$('#photoInput').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f || !photoTarget) return;
  try {
    const bmp = await createImageBitmap(f);
    const s = Math.min(bmp.width, bmp.height);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 128, 128);
    localStorage.setItem(photoKey(photoTarget), c.toDataURL('image/jpeg', 0.85));
    renderProfiles();
    toast(`Foto de ${photoTarget} atualizada`);
  } catch { toast('Não consegui usar essa imagem. Tente outra foto.'); }
});

/* ========== Detalhes ========== */
function descHTML(b) {
  if (b.description) return b.description.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('');
  return `<p class="muted">${b.enriched ? 'Sem texto disponível.' : 'Carregando…'}</p>`;
}

function dedupe(arr) {
  const seen = new Set();
  return arr.filter((l) => { const u = safeUrl(l.url); if (!u || seen.has(u)) return false; seen.add(u); return true; });
}
function linkList(arr, cls) {
  return arr.map((l) => `<a class="link ${cls}" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">
      <span>${esc(l.label)}</span>${l.price ? `<b>${esc(l.price)}</b>` : '<i>↗</i>'}</a>`).join('');
}
function linksHTML(b) {
  if (b.kind) return `${providersHTML(b)}<div class="lgroup">${b.tmdb || b.ticket ? '<h4>🔎 Procurar em cada serviço</h4>' : ''}${linkList(watchLinks(b), 'buy')}</div>
    <p class="muted small">Os links abrem a busca de cada serviço; nem todo título está em todos.
    ${b.info ? ` <a href="${esc(b.info)}" target="_blank" rel="noopener noreferrer">${b.tmdb ? 'Página no TMDB' : 'Página na Wikipédia'} ↗</a>` : ''}</p>`;
  const buy = dedupe([...b.buy, ...storeLinks(b)]);
  return `
    <div class="lgroup"><h4>🛒 Comprar</h4>${linkList(buy, 'buy')}</div>
    ${b.info ? `<p class="muted small"><a href="${esc(b.info)}" target="_blank" rel="noopener noreferrer">Ficha completa no ${b.source === 'google' ? 'Google Books' : 'Open Library'} ↗</a></p>` : ''}`;
}

function detailHTML(b) {
  const facts = [
    b.year && `<li><span>Ano</span>${esc(b.year)}</li>`,
    releaseLabel(b) && `<li><span>Estreia</span>${releaseLabel(b)}</li>`,
    b.pages && `<li><span>Páginas</span>${esc(b.pages)}</li>`,
    b.publisher && `<li><span>Editora</span>${esc(b.publisher)}</li>`,
    b.language && `<li><span>Idioma</span>${esc(b.language.toUpperCase())}</li>`,
    b.runtime && `<li><span>Duração</span>${Math.floor(b.runtime / 60) ? Math.floor(b.runtime / 60) + 'h ' : ''}${b.runtime % 60}min</li>`,
    b.seasons && `<li><span>Temporadas</span>${esc(b.seasons)}</li>`,
    b.episodes && `<li><span>Episódios</span>${esc(b.episodes)}</li>`,
    b.imdbRating && `<li><span>Nota IMDb</span>⭐ ${esc(b.imdbRating.toFixed(1).replace('.', ','))} / 10</li>`,
    b.tmdbRating && `<li><span>Nota TMDB</span>⭐ ${esc(b.tmdbRating.toFixed(1).replace('.', ','))} / 10</li>`,
    b.isbn && `<li><span>ISBN</span>${esc(b.isbn)}</li>`,
  ].filter(Boolean).join('');
  return `<div class="detail">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <div class="d-cover">${coverHTML(b, true)}</div>
    <div class="d-body">
      <h2>${esc(b.title)}</h2>
      ${b.subtitle ? `<p class="sub">${esc(b.subtitle)}</p>` : ''}
      <p class="authors">${esc(b.authors.join(', ') || 'Autor desconhecido')}</p>
      <div id="d-facts">${facts ? `<ul class="facts">${facts}</ul>` : ''}${b.kind ? peopleHTML(b) : ''}</div>
      ${b.categories.length ? `<div class="tags">${b.categories.map((c) => `<span>${esc(c)}</span>`).join('')}</div>` : ''}
      <div id="d-shelf" class="d-shelf"></div>
      <h3>${b.kind ? 'Sobre' : 'Sinopse'}</h3>
      <div id="d-desc" class="desc">${descHTML(b)}</div>
      <h3>${b.kind ? 'Onde assistir' : 'Onde comprar'}</h3>
      <div id="d-links">${linksHTML(b)}</div>
    </div>
  </div>`;
}

// Quem assistiu / quem leu: marca para cada pessoa; a nota é dada por ela, na lista dela
function whoHTML(id) {
  const pills = PROFILES.map((p) => {
    const e = p === profile ? shelf[id] : loadJSON(storeKeyFor(p), {})[id];
    const on = !!(e && e.status === 'read');
    return `<button class="pill who ${on ? 'on' : ''}" data-act="who" data-p="${esc(p)}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(p)}${on ? (e.rating ? ` <b>${'★'.repeat(e.rating)}</b>` : ' <i>sem nota</i>') : ''}</button>`;
  }).join('');
  return `<div class="who-row"><span>${isBooks() ? 'Quem leu' : 'Quem assistiu'}:</span>${pills}
    <small>Cada pessoa dá a sua nota na própria lista: toque no nome dela no topo do app.</small></div>`;
}
// Ingressos comprados (arquivo ingressos.json, atualizado a partir dos e-mails de compra): entram sozinhos na lista de filmes da pessoa
async function syncTickets() {
  let j;
  try { j = await getJSON('ingressos.json', 10000); } catch { return; }
  const seen = new Set(loadJSON('moema.ingressos.vistos', []));
  const added = {};
  for (const t of (j && j.items) || []) {
    if (!t.key || !t.filme || seen.has(t.key) || !PROFILES.includes(t.perfil)) continue;
    const mine = t.perfil === profile && section === 'filmes';
    const k = storeKeyFor(t.perfil, 'filmes');
    const st = mine ? shelf : loadJSON(k, {});
    const [dd, mm, yy] = String(t.data || '').split('/').map(Number);
    const [hh, mi] = String(t.hora || '12:00').split(':').map(Number);
    const when = yy ? new Date(yy, mm - 1, dd, hh || 12, mi || 0).getTime() : Date.now();
    const ticket = { cinema: t.cinema || '', data: t.data || '', hora: t.hora || '', sala: t.sala || '', formato: t.formato || '', endereco: t.endereco || '', fonte: t.fonte || 'Ingresso.com' };
    const list = Object.values(st);
    if (!list.some((e) => e.ticket && e.ticket.data === ticket.data && e.ticket.hora === ticket.hora)) {
      let e = list.find((x) => x.book && x.book.kind === 'movie' && norm(x.book.title) === norm(t.filme));
      if (e) { e.ticket = e.ticket || ticket; e.updatedAt = Date.now(); }
      else {
        const id = 'ingt:' + t.key;
        const b = {
          id, source: 'ingresso', kind: 'movie', title: t.filme, subtitle: t.original && norm(t.original) !== norm(t.filme) ? t.original : '',
          authors: ['Filme · visto no cinema'], year: String(t.ano || yy || ''), publisher: '', pages: 0, categories: [], language: '', isbn: '',
          cover: safeUrl(t.poster || ''), coverLarge: safeUrl(t.poster || ''), description: t.sinopse || '', runtime: t.duracao || 0,
          cast: t.elenco || [], directors: t.direcao || [], info: '', download: [], read: [], buy: [], enriched: true,
        };
        const past = when < Date.now();
        st[id] = { book: b, status: past ? 'read' : 'want', rating: 0, notes: '', tags: ['cinema'], page: 0, addedAt: Date.now(), updatedAt: Date.now(), ticket };
        if (past) st[id].finishedAt = when;
        if (mine) books.set(id, b);
      }
      if (mine) saveShelf(); else sysWrite(k, JSON.stringify(st));
      added[t.perfil] = (added[t.perfil] || 0) + 1;
    }
    seen.add(t.key);
  }
  localStorage.setItem('moema.ingressos.vistos', JSON.stringify([...seen]));
  const who = Object.keys(added);
  if (who.length) {
    renderHome();
    if (!$('#view-shelf').hidden) renderShelf();
    toast(`🎟️ ${who.map((p) => `${added[p]} ingresso(s) novo(s) em Filmes de ${p}`).join(' · ')}`);
  }
}
// Ingresso de cinema guardado junto do filme (dados copiados da conta na Ingresso.com)
function ticketHTML(e) {
  const t = e && e.ticket;
  if (!t) return '';
  const row = (l, v) => (v ? `<li><span>${l}</span>${esc(v)}</li>` : '');
  return `<div class="ticket"><strong>🎟️ Ingresso · ${esc(t.cinema || '')}</strong>
    <ul>${row('Sessão', [t.data, t.hora].filter(Boolean).join(' às '))}${row('Sala', [t.sala, t.formato].filter(Boolean).join(' · '))}${row('Assentos', t.assentos)}${row('Ingressos', t.tipos)}${row('Total', t.total)}${row('Código', t.codigo)}${row('Endereço', t.endereco)}</ul>
    ${Array.isArray(t.qrs) && t.qrs.length ? `<div class="tk-qrs">${t.qrs.map((q) => (/^data:image\//.test(q.img || '') ? `<figure><img src="${esc(q.img)}" alt="QR Code do ingresso ${esc(q.label || '')}"><figcaption>${esc(q.label || '')}</figcaption></figure>` : '')).join('')}</div><small class="tk-hint">Mostre o QR Code de cada ingresso na entrada da sala. Aumente o brilho da tela.</small>` : ''}
    <a href="${/velox/i.test(t.fonte || '') ? 'https://www.veloxtickets.com/' : 'https://www.ingresso.com/minha-conta/meus-pedidos'}" target="_blank" rel="noopener noreferrer">Abrir o ingresso na ${esc(t.fonte || 'Ingresso.com')} ↗</a></div>`;
}
function toggleWho(id, p) {
  const b = books.get(id);
  if (!b || !PROFILES.includes(p)) return;
  const mine = p === profile;
  const st = mine ? shelf : loadJSON(storeKeyFor(p), {});
  const e = st[id];
  const now = Date.now();
  let on = true;
  if (e && e.status === 'read') {
    on = false;
    if (e.rating || e.notes) { e.status = 'want'; delete e.finishedAt; e.updatedAt = now; } else delete st[id];
  } else if (e) { e.status = 'read'; e.finishedAt = e.finishedAt || now; e.updatedAt = now; }
  else st[id] = { book: b, status: 'read', rating: 0, notes: '', tags: [], page: 0, addedAt: now, updatedAt: now, finishedAt: now };
  if (mine) { saveShelf(); refresh(id); } else { localStorage.setItem(storeKeyFor(p), JSON.stringify(st)); renderDetailShelf(id); }
  toast(on ? `${p} ${isBooks() ? 'leu' : 'assistiu'} “${b.title}”` : `Desmarcado para ${p}`);
}
let monthEdit = '';
const monthValue = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthLabel = (ts) => new Date(ts).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
// Segurar o botão do status final (Lido / Visto) por 2 segundos abre a escolha do mês e ano
let readHold = null, readHoldUntil = 0;
function cancelReadHold() { if (readHold) { clearTimeout(readHold.t); readHold.btn.classList.remove('holding'); readHold = null; } }
document.addEventListener('pointerdown', (ev) => {
  const btn = ev.target.closest && ev.target.closest('#d-shelf .pill[data-status="read"]');
  if (!btn) return;
  const holder = btn.closest('[data-id]');
  const id = holder ? holder.dataset.id : '';
  if (!id) return;
  cancelReadHold();
  btn.classList.add('holding');
  readHold = { btn, x: ev.clientX, y: ev.clientY, t: setTimeout(() => {
    readHold = null;
    readHoldUntil = Date.now() + 900;
    monthEdit = id;
    if (!shelf[id] || shelf[id].status !== 'read') addOrUpdate(id, 'read');
    renderDetailShelf(id);
    const inp = $('#monthInput');
    if (inp) inp.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 2000) };
});
document.addEventListener('pointermove', (ev) => { if (readHold && Math.hypot(ev.clientX - readHold.x, ev.clientY - readHold.y) > 14) cancelReadHold(); });
['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, cancelReadHold));
document.addEventListener('click', (ev) => { if (Date.now() < readHoldUntil) { ev.stopPropagation(); ev.preventDefault(); } }, true);
document.addEventListener('contextmenu', (ev) => { if (ev.target.closest && ev.target.closest('#d-shelf .pill[data-status="read"]')) ev.preventDefault(); });

function renderDetailShelf(id) {
  const e = shelf[id];
  const box = $('#d-shelf');
  if (!box) return;
  let html = (isBooks() ? '' : whoHTML(id)) + ticketHTML(e) + `<div class="status-row">${Object.entries(STATUS).map(([k, v]) =>
    `<button class="pill ${e && e.status === k ? 'on' : ''}" data-act="status" data-status="${k}">${v}</button>`).join('')}
    ${e ? '<button class="pill danger" data-act="remove">Remover</button>' : ''}</div>`;
  if (e) {
    const pages = e.book.pages || 0;
    if (e.status === 'read') {
      const word = !e.book.kind ? 'Lido' : e.book.kind === 'movie' ? 'Assistido' : 'Finalizado';
      html += `<p class="done-note">✅ ${word}${e.finishedAt ? ' em ' + monthLabel(e.finishedAt) : ''}. <button class="linkbtn" data-act="month-edit">alterar mês/ano</button></p>`;
      if (monthEdit === id) {
        const d = new Date(e.finishedAt || Date.now());
        html += `<div class="month-row"><label>Mês e ano: <input id="monthInput" type="month" max="${monthValue(new Date())}" value="${monthValue(d)}"></label>
          <button class="btn small primary" data-act="month-save">Salvar</button></div>`;
      }
    }
    if (hasFmt(e)) {
      html += `<div class="fmt-row"><span>${e.status === 'read' ? 'Como leu' : 'Como está lendo'}:</span>${Object.entries(FMT).map(([k, v]) =>
        `<button class="pill ${e.fmt === k ? 'on' : ''}" data-act="fmt" data-fmt="${k}">${v}</button>`).join('')}</div>`;
    }
    html += `<div class="rate"><span>Avaliação de ${esc(profile)}:</span>${[1, 2, 3, 4, 5].map((n) =>
      `<button class="star ${n <= e.rating ? 'on' : ''}" data-act="rate" data-rate="${n}" aria-label="${n} estrela(s)">★</button>`).join('')}</div>`;
    if (e.status === 'reading' && e.book.kind === 'show') {
      html += `<div class="progress-edit"><label>Parei na temporada <input id="seasonInput" type="number" min="0" max="99" value="${e.season || ''}"></label>
        <label>episódio <input id="episodeInput" type="number" min="0" max="9999" value="${e.episode || ''}"></label></div>
        <button class="btn done-btn" data-act="status" data-status="read">✅ Terminei ${section === 'series' ? 'a série toda' : 'o dorama todo'}</button>`;
    } else if (e.status === 'reading' && e.book.kind === 'movie') {
      html += '<button class="btn done-btn" data-act="status" data-status="read">✅ Terminei de assistir</button>';
    } else if (e.status === 'reading' && !e.book.kind) {
      html += `<div class="progress-edit"><label>Estou na página <input id="pageInput" type="number" min="0" ${pages ? `max="${pages}"` : ''} value="${e.page || ''}"> ${pages ? `de ${pages}` : ''}</label>
        ${pages ? `<div class="bar big"><i style="width:${progressOf(e)}%"></i></div>` : ''}</div>`;
    }
    html += `<label class="field">Etiquetas <small>(separe por vírgula)</small>
        <input id="tagsInput" type="text" value="${esc((e.tags || []).join(', '))}" placeholder="${e.book.kind ? 'ex.: ver com a família, indicação, favorito' : 'ex.: presente, clube do livro, férias'}"></label>
      <label class="field">Minhas anotações
        <textarea id="notesInput" rows="3" placeholder="O que achei, quem indicou…">${esc(e.notes || '')}</textarea></label>
      <div class="d-ok"><button class="btn primary" data-act="close">OK</button></div>`;
  }
  box.innerHTML = html;
}

async function openDetail(id) {
  const b = books.get(id);
  if (!b) return;
  const d = $('#detail');
  d.dataset.id = id;
  d.innerHTML = detailHTML(b);
  renderDetailShelf(id);
  if (!d.open) openDlg(d);
  d.scrollTop = 0;
  if (!b.enriched || (b.tmdb && Date.now() - (b.provAt || 0) > 3 * 864e5)) { // streaming muda: confere de novo a cada 3 dias
    await enrich(b);
    if (shelf[id]) saveShelf();
    if (d.open && d.dataset.id === id) {
      $('#d-desc').innerHTML = descHTML(b);
      $('#d-links').innerHTML = linksHTML(b);
      const tmp = document.createElement('div');
      tmp.innerHTML = detailHTML(b);
      $('#d-facts').innerHTML = tmp.querySelector('#d-facts').innerHTML;
    }
    refresh(id);
  }
}

/* ========== Sorteio do próximo livro ========== */
let lastPick = '';
function openPicker() {
  const d = $('#picker');
  d.innerHTML = `<div class="pick-wrap">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>🎲 Qual será o próximo?</h2>
    <p class="muted">Sorteio entre os itens “${STATUS.want}” de ${esc(profile)} em ${S().name}.</p>
    <label class="pick-filter" ${isBooks() ? '' : 'hidden'}>Tamanho:
      <select id="pickPages">
        <option value="0">Qualquer</option>
        <option value="200">Até 200 páginas</option>
        <option value="350">Até 350 páginas</option>
        <option value="500">Até 500 páginas</option>
      </select></label>
    <div id="pickResult" class="pick-result"></div>
    <div class="pick-actions" id="pickActions"></div>
  </div>`;
  if (!d.open) openDlg(d);
  roll();
}

function candidates() {
  const max = Number(($('#pickPages') || {}).value || 0);
  return Object.entries(shelf).filter(([, e]) => e.status === 'want' && (!max || !e.book.pages || e.book.pages <= max));
}

function roll() {
  const c = candidates();
  const box = $('#pickResult'), actions = $('#pickActions'), d = $('#picker');
  if (!c.length) {
    delete d.dataset.id;
    box.innerHTML = `<p class="empty-pick">${Object.values(shelf).some((e) => e.status === 'want')
      ? 'Nada da lista cabe nesse filtro.'
      : `Ainda não há ${S().many} marcados como “${STATUS.want}”. Adicione alguns em “Biblioteca” e volte aqui!`}</p>`;
    actions.innerHTML = '<button class="btn primary" data-act="go-discover">Ir para a Biblioteca</button>';
    return;
  }
  actions.innerHTML = '';
  let i = 0;
  const spin = setInterval(() => {
    const [, e] = c[Math.floor(Math.random() * c.length)];
    box.innerHTML = `<p class="rolling">${esc(e.book.title)}</p>`;
    if (++i > 12) {
      clearInterval(spin);
      let pool = c.length > 1 ? c.filter(([id]) => id !== lastPick) : c;
      const [id, chosen] = pool[Math.floor(Math.random() * pool.length)];
      lastPick = id;
      d.dataset.id = id;
      const b = chosen.book;
      const short = b.description.length > 320 ? b.description.slice(0, 320).trim() + '…' : b.description;
      box.innerHTML = `<div class="pick">${coverHTML(b, true)}<div>
          <h3>${esc(b.title)}</h3><p class="authors">${esc(b.authors.join(', '))}</p>
          ${b.pages ? `<p class="muted">${b.pages} páginas</p>` : ''}
          ${short ? `<p class="pick-desc">${esc(short)}</p>` : ''}</div></div>`;
      actions.innerHTML = `<button class="btn" data-act="reroll">🎲 Sortear outro</button>
        <button class="btn" data-act="pick-open">Ver detalhes</button>
        <button class="btn primary" data-act="pick-start">${isBooks() ? '📖 Começar a ler' : '▶ Começar a ver'}</button>`;
    }
  }, 70);
}

/* ========== Importar lista de títulos (Kindle, Apple Books, Google Play Livros, Skeelo…) ========== */
function openImportList() {
  const d = $('#picker');
  delete d.dataset.id;
  d.innerHTML = `<div class="pick-wrap">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>📋 Importar lista de ${S().many}</h2>
    <p class="muted">${isBooks() ? 'Cole aqui os títulos da sua biblioteca do Kindle, Apple Books, Google Play Livros, Skeelo ou de qualquer outra lista, <strong>um livro por linha</strong>. Pode incluir o autor: “Título - Autor”.'
      : 'Cole aqui os nomes, <strong>um por linha</strong>.'}</p>
    <textarea id="listText" rows="9" placeholder="${isBooks() ? 'Dom Casmurro - Machado de Assis&#10;O Pequeno Príncipe&#10;Torto Arado - Itamar Vieira Junior' : 'Um nome por linha'}"></textarea>
    <label class="pick-filter">Adicionar como:
      <select id="listStatus">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <div id="listProgress" class="muted"></div>
    <div class="pick-actions"><button class="btn primary" data-act="import-run">Importar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}

async function findOne(q) {
  const saved = { ...search };
  Object.assign(search, { q, lang: '', free: false, start: 0, pop: false, re: null });
  try {
    let res;
    if (!isBooks()) res = await mediaSearch();
    else try { res = await googleSearch(); } catch { res = await olSearch(); }
    return res.items[0] || null;
  } catch { return null; } finally { Object.assign(search, saved); }
}

async function runImportList(btn) {
  const SEP = /\s+[-–—|;]\s+|\t|\s+por\s+(?=[A-ZÀ-Ú])/;
  const lines = [...new Set($('#listText').value.split(/\r?\n/)
    .map((s) => s.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim()).filter((s) => s.length > 1))].slice(0, 200);
  if (!lines.length) { toast('Cole pelo menos um título'); return; }
  const status = $('#listStatus').value;
  const prog = $('#listProgress');
  btn.disabled = true;
  let found = 0, manual = 0, dup = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!$('#picker').open) break;
    const [title, ...rest] = lines[i].split(SEP);
    prog.textContent = `Procurando ${i + 1} de ${lines.length}: ${title}`;
    let b = await findOne(lines[i].replace(SEP, ' '));
    if (b && !titleMatch(b.title, title)) b = null;
    if (!b) {
      manual++;
      b = { id: 'm:' + hash(section + norm(lines[i])), source: 'manual', kind: isBooks() ? undefined : (section === 'filmes' ? 'movie' : 'show'), title: title.trim(), subtitle: '', authors: rest.length ? [rest.join(' ').trim()] : [],
        year: '', publisher: '', pages: 0, categories: [], language: '', isbn: '', cover: '', coverLarge: '', description: '', info: '',
        download: [], read: [], buy: [], enriched: false };
    } else found++;
    if (shelf[b.id]) { dup++; continue; }
    const now = Date.now();
    books.set(b.id, b);
    shelf[b.id] = { book: b, status, rating: 0, notes: '', tags: [], page: 0, addedAt: now, updatedAt: now };
    if (status === 'read') shelf[b.id].finishedAt = now;
    saveShelf();
    await new Promise((r) => setTimeout(r, 250));
  }
  btn.disabled = false;
  prog.innerHTML = `<strong>Pronto!</strong> ${found} encontrado(s) com capa${manual ? `, ${manual} adicionado(s) só com o título` : ''}${dup ? `, ${dup} já estava(m) na lista` : ''}.`;
  renderShelf();
}

/* ========== Backup ========== */
function exportBackup() {
  const data = JSON.stringify({ app: 'livros-de-moema', version: 1, section, profile, exportedAt: new Date().toISOString(), shelf, goals }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = `listas-de-moca-${section}-${profile.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data.shelf !== 'object') throw new Error('formato');
    if ((data.section || 'livros') !== section) { toast(`Esse backup é de ${SECTIONS[data.section] ? SECTIONS[data.section].name : 'outra seção'}. Abra essa seção para importar.`); return; }
    let n = 0;
    for (const [id, e] of Object.entries(data.shelf)) {
      if (!e || !e.book || !e.book.title || !STATUS[e.status]) continue;
      e.book.authors = Array.isArray(e.book.authors) ? e.book.authors : [];
      e.book.download = Array.isArray(e.book.download) ? e.book.download : [];
      e.book.read = Array.isArray(e.book.read) ? e.book.read : [];
      e.book.buy = Array.isArray(e.book.buy) ? e.book.buy : [];
      e.book.categories = Array.isArray(e.book.categories) ? e.book.categories : [];
      e.book.description = String(e.book.description || '');
      shelf[id] = e;
      books.set(id, e.book);
      n++;
    }
    if (data.goals && typeof data.goals === 'object') { goals = { ...goals, ...data.goals }; localStorage.setItem(goalKey(), JSON.stringify(goals)); }
    saveShelf();
    renderShelf();
    toast(`${n} importado(s)`);
  } catch {
    toast('Arquivo de backup inválido');
  }
}

/* ========== Tema claro / escuro ========== */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('moema.tema', t);
  const b = $('#themeBtn');
  if (b) { b.textContent = t === 'dark' ? '☀️' : '🌙'; b.title = t === 'dark' ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'; }
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = t === 'dark' ? '#17231e' : '#1f3d34';
}
setTheme(localStorage.getItem('moema.tema') || 'dark');

/* ========== Voltar (botão do app e o voltar do celular) ========== */
let skipPop = 0;
function pushNav(nav) { try { history.pushState({ nav }, ''); } catch { /* sem histórico */ } }
function openDlg(dlg) { dlg.showModal(); pushNav('dialog'); }
function goBack() { // desfaz um passo: janela aberta → estante → busca → abertura
  const open = $$('dialog[open]');
  if (open.length) { skipPop++; open[open.length - 1].close(); setTimeout(() => { skipPop = 0; }, 0); return; }
  if (!$('#home').hidden) return;
  if (area) { showHome(); return; }
  if (!$('#view-shelf').hidden) { showView('discover', true); return; }
  if (search.user) {
    const g = genresNow()[0];
    $('#q').value = '';
    if ($('#genreSel')) $('#genreSel').value = '0';
    startSearch(g[1], g[0], !!g[2], !isBooks(), g[3] || null);
    return;
  }
  showHome();
}
function backBtn() { if (history.state && history.state.nav) history.back(); else goBack(); }
window.addEventListener('popstate', () => { if (skipPop) { skipPop--; return; } goBack(); });

/* ========== Eventos ========== */
function showView(v, fromBack) {
  if (v === 'shelf' && $('#view-shelf').hidden && !fromBack) pushNav('shelf');
  $('#view-discover').hidden = v !== 'discover';
  $('#view-shelf').hidden = v !== 'shelf';
  paintTabs();
  if (v === 'shelf') renderShelf();
  window.scrollTo({ top: 0 });
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  const holder = el.closest('[data-id]');
  const id = holder ? holder.dataset.id : '';
  switch (act) {
    case 'tab': if (el.dataset.view === 'shelf') shelfFilter = el.dataset.f || 'all'; showView(el.dataset.view); wishSearch(); break;
    case 'month-edit': monthEdit = monthEdit === id ? '' : id; renderDetailShelf(id); break;
    case 'month-save': {
      const e = shelf[id], m = /^(\d{4})-(\d{2})$/.exec(($('#monthInput') || {}).value || '');
      if (!e || !m) { toast('Escolha o mês e o ano.'); break; }
      e.finishedAt = new Date(+m[1], +m[2] - 1, 15, 12).getTime();
      e.updatedAt = Date.now();
      monthEdit = '';
      saveShelf();
      refresh(id);
      toast(`Data registrada: ${monthLabel(e.finishedAt)}`);
      break;
    }
    case 'profile': switchProfile(el.dataset.p); break;
    case 'home': showHome(); break;
    case 'person': {
      const n = el.dataset.n;
      $('#detail').close();
      showView('discover');
      $('#q').value = n;
      $$('#genres .chip').forEach((c) => c.classList.remove('on'));
      startSearch(n, `Resultados para “${n}”`, false, false, null, true);
      break;
    }
    case 'back': backBtn(); break;
    case 'who': toggleWho(id, el.dataset.p); break;
    case 'theme': setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); break;
    case 'section': leaveHome(el.dataset.s); break;
    case 'more': runSearch(false); break;
    case 'open': openDetail(id); break;
    case 'want': addOrUpdate(id, 'want'); break;
    case 'status': addOrUpdate(id, el.dataset.status); break;
    case 'remove': removeBook(id); break;
    case 'fmt': {
      const e = shelf[id];
      if (!e) break;
      if (e.fmt === el.dataset.fmt) delete e.fmt; else e.fmt = el.dataset.fmt;
      e.updatedAt = Date.now();
      saveShelf();
      refresh(id);
      break;
    }
    case 'fmt-filter': fmtFilter = fmtFilter === el.dataset.f ? '' : el.dataset.f; renderShelf(); break;
    case 'rate': {
      const e = shelf[id];
      if (!e) break;
      const n = Number(el.dataset.rate);
      e.rating = e.rating === n ? 0 : n;
      e.updatedAt = Date.now();
      saveShelf();
      refresh(id);
      break;
    }
    case 'close': el.closest('dialog').close(); break;
    case 'pick': openPicker(); break;
    case 'reroll': roll(); break;
    case 'pick-open': $('#picker').close(); openDetail(id); break;
    case 'pick-start': $('#picker').close(); addOrUpdate(id, 'reading'); break;
    case 'go-discover': $('#picker').close(); showView('discover'); break;
    case 'shelf-filter': shelfFilter = el.dataset.f; renderShelf(); break;
    case 'tag-filter': tagFilter = tagFilter === el.dataset.t ? '' : el.dataset.t; renderShelf(); break;
    case 'export': exportBackup(); break;
    case 'import-list': openImportList(); break;
    case 'import-run': runImportList(el); break;
  }
});

// Fecha o modal ao clicar fora
$$('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
$$('dialog').forEach((d) => d.addEventListener('close', () => {
  if (skipPop) return; // fechado pelo próprio Voltar
  if (history.state && history.state.nav === 'dialog') { skipPop++; history.back(); }
}));

// Campos editáveis do detalhe (anotações, etiquetas, página) e meta
let saveTimer;
document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (t.id === 'goalInput') {
    const v = Math.max(0, Math.min(999, parseInt(t.value, 10) || 0));
    goals[year] = v;
    localStorage.setItem(goalKey(), JSON.stringify(goals));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { renderGoal(); const g = $('#goalInput'); g.focus(); g.setSelectionRange?.(99, 99); }, 600);
    return;
  }
  const id = $('#detail').dataset.id;
  const e = shelf[id];
  if (!e || !t.closest('#d-shelf')) return;
  if (t.id === 'notesInput') e.notes = t.value;
  if (t.id === 'tagsInput') e.tags = [...new Set(t.value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
  if (t.id === 'seasonInput') e.season = Math.max(0, parseInt(t.value, 10) || 0);
  if (t.id === 'episodeInput') e.episode = Math.max(0, parseInt(t.value, 10) || 0);
  if (t.id === 'pageInput') {
    const pages = e.book.pages || 0;
    e.page = Math.max(0, parseInt(t.value, 10) || 0);
    if (pages) e.page = Math.min(e.page, pages);
    const bar = $('#d-shelf .bar i');
    if (bar) bar.style.width = progressOf(e) + '%';
  }
  e.updatedAt = Date.now();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveShelf();
    if (e.status === 'reading' && e.book.pages && e.page >= e.book.pages) addOrUpdate(id, 'read');
    else {
      $$(`#results .card[data-id="${CSS.escape(id)}"]`).forEach((c) => { c.outerHTML = cardHTML(e.book); });
      if (!$('#view-shelf').hidden) renderShelf();
    }
  }, 500);
});

// Imagem de capa que não carrega → tenta a menor, depois mostra capa desenhada
document.addEventListener('error', (ev) => {
  const img = ev.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('cover')) return;
  if (img.dataset.fallback) { const fb = img.dataset.fallback; img.dataset.fallback = ''; img.src = fb; return; }
  const holder = img.closest('[data-id]');
  const b = holder && books.get(holder.dataset.id);
  img.outerHTML = b ? phHTML(b) : '';
}, true);

$('#searchForm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const q = $('#q').value.trim();
  if (!q) return;
  $$('#genres .chip').forEach((c) => c.classList.remove('on'));
  startSearch(q, `Resultados para “${q}”`, $('#freeOnly').checked, false, null, true);
});
$('#lang').addEventListener('change', () => { search.lang = $('#lang').value; if (search.q) runSearch(true); });
$('#freeOnly').addEventListener('change', () => { search.free = $('#freeOnly').checked; if (search.q) runSearch(true); });
$('#shelfSearch').addEventListener('input', renderShelf);
$('#shelfSearch').addEventListener('input', wishSearchSoon);
$('#shelfSearch').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { clearTimeout(wishTimer); wishSearch(); ev.target.blur(); } });
$('#shelfSort').addEventListener('change', renderShelf);
$('#importFile').addEventListener('change', (ev) => { const f = ev.target.files[0]; if (f) importBackup(f); ev.target.value = ''; });
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'pickPages') roll();
});

/* ========== Início ========== */
applySection(section, true);
{
  let tela = null;
  try { tela = JSON.parse(sessionStorage.getItem('moema.tela')); } catch { tela = null; }
  screenReady = true;
  if (tela && !tela.home) {
    $('#home').hidden = true;
    if (tela.area === 'receitas' || tela.area === 'drinks' || tela.area === 'metas') { pendingArea = tela.area; saveScreen(false); }
    else if (tela.view === 'shelf') { shelfFilter = ['want', 'reading', 'read'].includes(tela.f) ? tela.f : 'all'; showView('shelf', true); }
    else saveScreen(false);
  } else showHome();
}
/* ========== Sincronização entre aparelhos (sync.js) ========== */
// Chamado pelo sync.js quando chegam mudanças de outro aparelho
// Ao unir aparelhos, o mesmo ingresso pode chegar duas vezes (um criado aqui, outro vindo de fora): fica só um
function dedupTickets() {
  for (const p of PROFILES) {
    const k = storeKeyFor(p, 'filmes'), st = loadJSON(k, {}), byT = {};
    let ch = false;
    for (const [id, e] of Object.entries(st)) if (e && e.book) (byT[norm(e.book.title)] = byT[norm(e.book.title)] || []).push(id);
    for (const ids of Object.values(byT)) {
      const keep = ids.find((i) => !i.startsWith('ingt:'));
      if (ids.length < 2 || !keep) continue;
      for (const i of ids) {
        if (!i.startsWith('ingt:')) continue;
        const a = st[i], b = st[keep];
        if (!b.ticket && a.ticket) b.ticket = a.ticket;
        if (!b.rating && a.rating) b.rating = a.rating;
        if (!b.notes && a.notes) b.notes = a.notes;
        delete st[i]; ch = true;
      }
    }
    if (ch) sysWrite(k, JSON.stringify(st));
  }
}
// Gravação feita pelo próprio app (ingressos, união de duplicados): vale para as listas das três pessoas
function sysWrite(k, v) { const was = window.moemaLivre; window.moemaLivre = true; try { localStorage.setItem(k, v); } finally { window.moemaLivre = was; } }
// O mesmo título cadastrado duas vezes por fontes diferentes (cadastro antigo x busca nova) vira um só.
// Fica o da busca atual (tm:), com a nota mais recente, as anotações e etiquetas dos dois e a data mais antiga. Refilmagens (anos diferentes) não se misturam.
function mergeDupes(st) {
  const rank = (id) => (id.startsWith('tm:') ? 0 : /^ingt?:/.test(id) ? 2 : 1);
  const groups = {};
  let ch = false;
  for (const [id, e] of Object.entries(st)) if (e && e.book && e.book.title) (groups[norm(e.book.title)] = groups[norm(e.book.title)] || []).push(id);
  for (const ids of Object.values(groups)) {
    if (ids.length < 2) continue;
    ids.sort((a, b) => rank(a) - rank(b) || (st[a].addedAt || 0) - (st[b].addedAt || 0));
    const k = st[ids[0]];
    for (const i of ids.slice(1)) {
      const a = st[i], ya = Number(a.book.year) || 0, yk = Number(k.book.year) || 0;
      if (ya && yk && Math.abs(ya - yk) > 1) continue;
      if (a.book.kind && k.book.kind && a.book.kind !== k.book.kind) continue;
      if (a.rating && (!k.rating || (a.updatedAt || 0) > (k.updatedAt || 0))) k.rating = a.rating;
      if (a.notes && a.notes !== k.notes) k.notes = k.notes ? `${k.notes}\n${a.notes}` : a.notes;
      k.tags = [...new Set([...(k.tags || []), ...(a.tags || [])])];
      const order = ['want', 'reading', 'read'];
      if (order.indexOf(a.status) > order.indexOf(k.status)) k.status = a.status;
      for (const f of ['addedAt', 'startedAt', 'finishedAt']) if (a[f] && (!k[f] || a[f] < k[f])) k[f] = a[f];
      if (k.status !== 'read') delete k.finishedAt;
      if ((a.page || 0) > (k.page || 0)) k.page = a.page;
      for (const f of Object.keys(a)) if (!(f in k) || k[f] == null || k[f] === '') k[f] = a[f];
      k.updatedAt = Date.now();
      delete st[i]; ch = true;
    }
  }
  return ch;
}
function dedupTitles() {
  let mine = false;
  for (const p of PROFILES) for (const s of ['filmes', 'series', 'doramas']) {
    const k = storeKeyFor(p, s), st = loadJSON(k, {});
    if (!mergeDupes(st)) continue;
    sysWrite(k, JSON.stringify(st));
    if (k === storeKey()) mine = true;
  }
  if (mine) { shelf = loadJSON(storeKey(), {}); Object.entries(shelf).forEach(([id, e]) => { if (e && e.book) books.set(id, e.book); }); paintCounts(); renderShelf(); renderGoal(); }
}
window.moemaSyncRefresh = (keys, extras) => {
  if (keys.some((k) => k.includes('.filmes.'))) dedupTickets();
  if (keys.some((k) => /\.(filmes|series|doramas)\./.test(k))) dedupTitles();
  if (keys.includes(storeKey()) || extras) {
    shelf = loadJSON(storeKey(), {});
    goals = loadJSON(goalKey(), {});
    Object.entries(shelf).forEach(([id, e]) => { if (e && e.book) books.set(id, e.book); });
    paintCounts();
    renderShelf(); renderGoal();
  }
  if (extras) renderProfiles();
};
// Quem entra com a conta Google cai direto no próprio nome
window.moemaSyncPerson = (who) => { if (PROFILES.includes(who) && who !== profile) switchProfile(who); };
const SYNC_TXT = { off: 'Desligada', signedout: 'Entre de novo com a sua conta', connecting: 'Conectando…', sending: 'Enviando…', ok: 'Tudo sincronizado', offline: 'Sem internet: envia quando voltar', error: 'Sem conexão com a nuvem: tentando de novo', denied: 'Conta não liberada', choose: 'Falta escolher o seu nome' };
let syncPeople = null;
function syncPaint() {
  const s = moemaSync.state(), b = $('#syncBtn');
  b.textContent = s === 'off' ? '☁️' : (s === 'ok' ? '☁️✓' : (s === 'connecting' || s === 'sending' ? '☁️…' : '☁️!'));
  b.title = `Sincronização: ${SYNC_TXT[s] || s}`;
  const d = $('#picker');
  if (d.open && d.querySelector('.sync-box')) {
    if (d.dataset.syncState !== s && !['sending', 'ok', 'connecting', 'offline', 'error'].includes(s)) openSync();
    else { d.dataset.syncState = s; const st = $('#syncState'); if (st) st.textContent = SYNC_TXT[s] || s; }
  }
}
function openSync() {
  const d = $('#picker'), s = moemaSync.state(), u = moemaSync.user();
  d.dataset.syncState = s;
  let body;
  if (s === 'denied') {
    body = `<p>A conta <strong>${esc(u ? u.email : '')}</strong> ainda não foi liberada para estas listas.</p>
      <p>Peça para o Marco liberar o seu e-mail (no app dele, em ☁️) e entre de novo.</p>
      <div class="pick-actions"><button class="btn primary" data-act="sync-out">Usar outra conta</button></div>`;
  } else if (s === 'choose') {
    body = `<p>Você entrou como <strong>${esc(u ? u.email : '')}</strong>. Qual é o seu nome no app?</p>
      <div class="pick-actions">${PROFILES.map((p) => `<button class="btn" data-act="sync-me" data-p="${esc(p)}">${esc(p)}</button>`).join('')}</div>`;
  } else if (moemaSync.enabled() && u) {
    body = `<p>Você entrou como <strong>${esc(u.email)}</strong> e este aparelho abre nas listas de <strong>${esc(moemaSync.person())}</strong>.</p>
      <p>Situação: <strong id="syncState">${esc(SYNC_TXT[s] || s)}</strong></p>
      ${moemaSync.isAdmin() ? `<h3>Pessoas com acesso</h3><div id="syncPeople" class="sync-people">${syncPeopleHTML()}</div>
        <div class="sync-row"><input id="syncEmail" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e-mail do Gmail da pessoa">
        <select id="syncName" aria-label="Nome no app">${PROFILES.map((p) => `<option>${esc(p)}</option>`).join('')}</select>
        <button class="btn primary" data-act="sync-add">Liberar</button></div>
        <p class="sync-warn">Só as contas desta lista conseguem ver e alterar as listas. Cada pessoa entra com a própria conta Google no aparelho dela.</p>` : ''}
      <div class="pick-actions"><button class="btn" data-act="sync-out">Sair neste aparelho</button></div>`;
  } else {
    body = `<p>Entre com a sua conta Google para manter livros, séries, doramas, filmes, notas e fotos iguais em todos os aparelhos da família, sempre.</p>
      <p>O app reconhece quem é você pela conta e já abre nas suas listas.</p>
      ${s === 'signedout' ? '<p class="sync-warn">Este aparelho saiu da conta. Entre de novo para voltar a sincronizar.</p>' : ''}
      ${s === 'error' && moemaSync.lastError() ? `<p class="sync-warn">Não deu certo: ${esc(moemaSync.lastError())}</p>` : ''}<div class="pick-actions"><div id="gBtn" class="g-btn"><small>Carregando o botão do Google…</small></div></div>`;
  }
  d.innerHTML = `<div class="sync-box"><button class="close" data-act="close" aria-label="Fechar">✕</button><h2>☁️ Sincronizar aparelhos</h2>${body}</div>`;
  if (!d.open) openDlg(d);
  const gb = $('#gBtn'); if (gb) moemaSync.mountButton(gb).catch(() => { gb.innerHTML = '<small>Sem internet para carregar o login do Google.</small>'; });
  if (moemaSync.enabled() && moemaSync.isAdmin() && !syncPeople) loadSyncPeople();
}
function syncPeopleHTML() {
  if (!syncPeople) return '<small>Carregando…</small>';
  const rows = Object.entries(syncPeople);
  if (!rows.length) return '<small>Ninguém liberado ainda.</small>';
  return rows.map(([k, name]) => `<div class="sync-person"><span><strong>${esc(name)}</strong> · ${esc(moemaSync.emailOf(k))}</span>
    <button class="btn" data-act="sync-del" data-e="${esc(moemaSync.emailOf(k))}" aria-label="Tirar o acesso">Tirar</button></div>`).join('');
}
async function loadSyncPeople() {
  try { syncPeople = await moemaSync.members(); } catch { syncPeople = {}; }
  const el = $('#syncPeople'); if (el) el.innerHTML = syncPeopleHTML();
}
document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act^="sync"]'); if (!el) return;
  try {
    switch (el.dataset.act) {
      case 'sync': openSync(); break;
      case 'sync-out':
        if (confirm('Sair da conta neste aparelho? As listas continuam aqui, mas param de ser atualizadas.')) { syncPeople = null; await moemaSync.signOut(); openSync(); }
        break;
      case 'sync-me': await moemaSync.setMember(moemaSync.user().email, el.dataset.p); syncPeople = null; toast(`☁️ Você é ${el.dataset.p}`); break;
      case 'sync-add': {
        const em = ($('#syncEmail').value || '').trim().toLowerCase();
        await moemaSync.setMember(em, $('#syncName').value);
        toast(`Acesso liberado para ${em}`); await loadSyncPeople(); $('#syncEmail').value = ''; break;
      }
      case 'sync-del':
        if (el.dataset.e === moemaSync.user().email) { toast('Essa é a sua própria conta.'); break; }
        if (confirm(`Tirar o acesso de ${el.dataset.e}?`)) { await moemaSync.removeMember(el.dataset.e); await loadSyncPeople(); }
        break;
    }
  } catch (e) {
    const m = String((e && (e.code || e.message)) || e);
    toast(/popup-blocked/.test(m) ? 'O navegador bloqueou a janela de login. Permita pop-ups e tente de novo.'
      : /popup-closed|cancelled/.test(m) ? 'Login cancelado.'
      : /inválido/.test(m) ? 'E-mail inválido.'
      : /sem internet|network/.test(m) ? 'Sem internet para entrar agora.' : `Não deu certo: ${m}`);
  }
});
let syncWas = moemaSync.state();
moemaSync.onChange(() => {
  const s = moemaSync.state();
  if (s === 'ok' && syncWas !== 'ok' && syncWas !== 'sending') toast(`☁️ Sincronizado como ${moemaSync.person()}`);
  if ((s === 'denied' || s === 'choose') && syncWas !== s) openSync();
  syncWas = s; syncPaint();
});
syncPaint();
moemaSync.whenReady().then(() => { dedupTickets(); dedupTitles(); return syncTickets(); });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Assunto escolhido no seletor
document.addEventListener('change', (ev) => {
  if (ev.target.id !== 'genreSel') return;
  const g = genresNow()[Number(ev.target.value)];
  if (!g) return;
  $('#q').value = '';
  startSearch(g[1], g[0], !!g[2], !isBooks(), g[3] || null);
});

// Capas do TMDB: algumas redes não alcançam image.tmdb.org. O app testa ao abrir e, se não der, busca as capas por um cache público de imagens (wsrv.nl).
(() => {
  const viaCache = (u) => 'https://wsrv.nl/?url=' + encodeURIComponent(u.replace(/^https?:\/\//, ''));
  const isTm = (u) => /^https:\/\/image\.tmdb\.org\//.test(u || '');
  let down = sessionStorage.getItem('moema.tmdbimg') === 'fora';
  const fix = (img) => { const u = img.getAttribute('src'); if (down && isTm(u)) img.src = viaCache(u); };
  const fixAll = () => document.querySelectorAll('img').forEach(fix);
  const setDown = () => { down = true; sessionStorage.setItem('moema.tmdbimg', 'fora'); fixAll(); };
  new MutationObserver((ms) => {
    if (!down) return;
    for (const m of ms) {
      if (m.type === 'attributes') fix(m.target);
      else m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.tagName === 'IMG') fix(n); else n.querySelectorAll('img').forEach(fix); });
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  if (down) { fixAll(); return; }
  const probe = new Image();
  const timer = setTimeout(setDown, 3500);
  probe.onload = () => clearTimeout(timer);
  probe.onerror = () => { clearTimeout(timer); setDown(); };
  probe.src = 'https://image.tmdb.org/t/p/w92/t5P4tXxvPt2K8sVUBU0Flzg3IDV.jpg?t=' + Date.now();
})();

/* ========== Botão × para limpar os campos de busca ========== */
(() => {
  document.querySelectorAll('input[type=search]').forEach((inp) => {
    const wrap = document.createElement('span');
    wrap.className = 'clearable' + (inp.id === 'q' ? ' wide' : '');
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clear-x';
    btn.setAttribute('aria-label', 'Limpar o texto');
    btn.textContent = '×';
    btn.hidden = true;
    wrap.appendChild(btn);
    const paint = () => { btn.hidden = !inp.value; };
    inp.addEventListener('input', paint);
    inp.addEventListener('change', paint);
    btn.addEventListener('click', () => {
      inp.value = '';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      paint();
      inp.focus();
    });
    setInterval(paint, 800); // cobre textos colocados pelo próprio app (ex.: busca por assunto)
  });
})();
