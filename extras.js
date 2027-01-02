// Áreas fora das listas: Receitas e Metas (cada pessoa tem as suas; sincronizam como as listas).
// Carregado depois do app.js: usa $, esc, toast, profile, loadJSON, openDlg, pushNav, saveScreen, area, pendingArea.
/* global $, $$, esc, toast, profile, loadJSON, openDlg, pushNav, saveScreen, S, safeUrl */
const AREAS = { receitas: { icon: '🍳', name: 'Receitas' }, drinks: { icon: '🍹', name: 'Drinks' }, metas: { icon: '🎯', name: 'Metas' }, medicamentos: { icon: '💊', name: 'Medicamentos' } };
// Drinks e Bar são da casa: os três veem e mudam a mesma lista (guardada na chave do Marco, onde já estavam).
const X_SHARED = { drinks: 'Marco', bar: 'Marco', favdrinks: 'Marco' };
const xKey = (a, p = profile) => `moema.lista.v1.${a}.${X_SHARED[a] || p}`;
const xLoad = (a) => loadJSON(xKey(a), {});
let roRcOpen = false; // receita de outra pessoa liberada para edição (botão Editar segurado por 2 s)
function xSave(a, obj) {
  const free = roRcOpen && (a === 'receitas' || a === 'drinks');
  if (free) window.moemaLivre = true;
  try { localStorage.setItem(xKey(a), JSON.stringify(obj)); return true; }
  catch { toast('Sem espaço neste aparelho para salvar. Tente uma foto menor.'); return false; }
  finally { if (free) window.moemaLivre = false; }
}
const xId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const xNum = (v) => { // aceita "1.500,5", "1,5" e "1.5"
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};
const xFmt = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const xNorm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const xLines = (s) => String(s || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/* ---------- Entrar e sair de uma área ---------- */
function openArea(a, restore) {
  if (!AREAS[a]) return;
  area = a;
  document.body.dataset.area = a;
  rcMode(a);
  $('#view-receitas').hidden = a !== 'receitas' && a !== 'drinks';
  $('#view-metas').hidden = a !== 'metas';
  $('#view-medicamentos').hidden = a !== 'medicamentos';
  $('#brandSub').textContent = `${AREAS[a].icon} ${AREAS[a].name}`;
  const h = $('#home');
  if (!restore && !h.hidden) {
    pushNav('area');
    h.classList.add('leaving');
    setTimeout(() => { h.hidden = true; h.classList.remove('leaving'); }, 480);
  }
  saveScreen(false);
  renderArea();
  window.scrollTo({ top: 0 });
}
function closeArea() {
  area = '';
  delete document.body.dataset.area;
  $('#view-receitas').hidden = true;
  $('#view-metas').hidden = true;
  $('#view-medicamentos').hidden = true;
  $('#brandSub').textContent = `${S().icon} ${S().name}`;
}
function renderArea() {
  if (area === 'receitas' || area === 'drinks') renderRecipes();
  else if (area === 'metas') renderGoalsX();
  else if (area === 'medicamentos') renderMeds();
}

/* ---------- Receitas ---------- */
let RC_CATS = { Salgado: '🍲', Doce: '🍰', Massa: '🍝', 'Carne e frango': '🍗', Peixe: '🐟', Sopa: '🥣', Salada: '🥗', Lanche: '🥪', 'Pão e bolo': '🍞', Bebida: '🥤', Outros: '🍽️' };
// Classificação: uma receita pode ter várias
let RC_TAGS = { Carnes: '🥩', Frango: '🍗', Peixe: '🐟', Vegetariana: '🥦', Vegana: '🌱', Fitness: '💪', 'Low carb': '🥑', 'Sem glúten': '🌾', 'Sem lactose': '🥛', 'Rápida': '⚡', 'Para festa': '🎉' };
const rcTagsOf = (b) => (Array.isArray(b.tags) ? b.tags : []).filter((t) => RC_TAGS[t]);
const rcTagPills = (b) => rcTagsOf(b).map((t) => `<span class="rc-tagpill">${RC_TAGS[t]} ${esc(t)}</span>`).join('');
let rcTagFilter = '';
let rcBarMode = ''; // filtro pelo bar: '' (desligado), 'ok' (dá para fazer) ou 'one' (falta só uma bebida)
// Drinks usam a mesma tela das receitas, com outra lista, outros rótulos e o catálogo de drinks.js
/* global DRINKS_MAP */
const FOOD = { cats: RC_CATS, tags: RC_TAGS, store: 'receitas', many: 'Receitas', newBtn: '+ Nova receita', formNew: 'Nova receita', formEdit: 'Editar receita', saved: 'Receita salva', gone: 'Receita excluída', delQ: 'Excluir a receita',
  needName: 'Escreva o nome da receita.', allCats: 'Todas as categorias', catLabel: 'Categoria', noCat: 'Sem categoria', tagLabel: 'Classificação', search: 'Buscar receita ou ingrediente…', ph: '🍽️', titlePh: 'Ex.: Bolo de cenoura', saveBtn: 'Salvar receita', webQ: '' };
const DRINK = { cats: { Refrescante: '🧊', Frutado: '🍓', 'Cremoso e doce': '🥥', Forte: '🥃', Quente: '☕' },
  tags: { 'Cachaça': '🎋', Vodka: '🍸', Gin: '🌿', Rum: '🏝️', Tequila: '🌵', Whisky: '🥃', Vinho: '🍷', Espumante: '🥂', Cerveja: '🍺', Conhaque: '🍇', 'Licor e vermute': '🍒', 'Outras bebidas': '🍶', 'Café': '☕', 'Sem álcool': '🧃' },
  store: 'drinks', many: 'Drinks', newBtn: '+ Novo drink', formNew: 'Novo drink', formEdit: 'Editar drink', saved: 'Drink salvo', gone: 'Drink excluído', delQ: 'Excluir o drink',
  needName: 'Escreva o nome do drink.', allCats: 'Todos os estilos', catLabel: 'Estilo', noCat: 'Sem estilo', tagLabel: 'Bebida', search: 'Buscar drink pelo nome ou ingrediente…', ph: '🍹', titlePh: 'Ex.: Caipirinha', saveBtn: 'Salvar drink', webQ: 'drink ' };
let RC = FOOD;
function rcMode(a) {
  const m = a === 'drinks' ? DRINK : FOOD;
  if (m !== RC) { rcTagFilter = ''; rcBarMode = ''; $('#rcSearch').value = ''; $('#rcCat').value = ''; }
  RC = m; RC_CATS = m.cats; RC_TAGS = m.tags;
}
const rcAll = () => (RC.store === 'drinks' ? { ...DRINKS_MAP, ...xLoad('drinks') } : xLoad('receitas'));
// Sites de receitas: o app só abre a busca neles (o conteúdo é de cada site)
const RC_SITES = [
  ['TudoGostoso', 'https://www.tudogostoso.com.br/', 'https://www.tudogostoso.com.br/busca?q='],
  ['Receiteria', 'https://www.receiteria.com.br/', 'https://www.receiteria.com.br/?s='],
  ['Panelinha', 'https://panelinha.com.br/', 'https://panelinha.com.br/busca?query='],
  ['Receitas Nestlé', 'https://www.receitasnestle.com.br/', 'https://www.receitasnestle.com.br/busca?q='],
];
function openAbout() {
  const d = $('#xdlg');
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box about">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>Sobre e créditos</h2>
    <p><strong>Listas de Moca</strong> · Dados de <a href="https://books.google.com" target="_blank" rel="noopener">Google Books</a>,
      <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>,
      <a href="https://www.gutenberg.org" target="_blank" rel="noopener">Project Gutenberg</a>,
      <a href="https://pt.wikipedia.org" target="_blank" rel="noopener">Wikipédia</a>,
      <a href="https://www.themoviedb.org" target="_blank" rel="noopener">TMDB</a>, IMDb, JustWatch e Ingresso.com.</p>
    <p>Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.</p>
    <p>Downloads indicados apenas de fontes gratuitas e legais. As buscas de receitas abrem os sites de origem.</p>
    <p>Fotos dos drinks: <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>, sob licenças livres (autoria na página de cada imagem).</p>
    <p>Fotos das garrafas do bar: <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a> e Wikimedia Commons.</p>
  </div>`;
  if (!d.open) openDlg(d);
}
let rcDraft = null; // receita em edição: { id, photo }

// Favoritos: segurar o cartão por 3 segundos. Receitas: de cada pessoa. Drinks: os mesmos para os três.
const rcFavStore = () => (RC.store === 'drinks' ? 'favdrinks' : 'favreceitas');
const rcFavs = () => { const f = xLoad(rcFavStore()); return new Set(Object.keys(f).filter((k) => f[k] && f[k].fav)); };
function rcFavToggle(id) {
  const st = rcFavStore(), all = xLoad(st), now = Date.now(), on = !(all[id] && all[id].fav);
  all[id] = { addedAt: (all[id] && all[id].addedAt) || now, updatedAt: now, fav: on, book: { id, kind: 'fav' } };
  if (!xSave(st, all)) return;
  renderRecipes();
  toast(on ? '⭐ Favorito: fica no começo da lista' : 'Tirado dos favoritos');
}
function renderRecipes() {
  const all = Object.values(rcAll()).filter((e) => e && e.book), favs = rcFavs();
  $('#rcTitle').textContent = RC.store === 'drinks' ? 'Drinks' : `${RC.many} de ${profile}`;
  $('[data-act="rc-new"]').textContent = RC.newBtn;
  $('#rcSearch').placeholder = RC.search;
  const sel = $('#rcCat'), cur = sel.value;
  const used = [...new Set(all.map((e) => e.book.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  sel.innerHTML = `<option value="">${RC.allCats}</option>` + used.map((c) => `<option value="${esc(c)}">${RC_CATS[c] || '🍽️'} ${esc(c)}</option>`).join('');
  sel.value = used.includes(cur) ? cur : '';
  const usedTags = Object.keys(RC_TAGS).filter((t) => all.some((e) => rcTagsOf(e.book).includes(t)));
  if (!usedTags.includes(rcTagFilter)) rcTagFilter = '';
  const isBar = RC.store === 'drinks', stock = isBar ? barStock() : [];
  $('#barBtn').hidden = !isBar;
  if (isBar) $('#barBtn').textContent = `Meu bar${stock.length ? ` (${stock.length})` : ''}`;
  if (!isBar) rcBarMode = '';
  $('#rcTags').innerHTML = (isBar ? `<button class="chip bar-chip ${rcBarMode === 'ok' ? 'on' : ''}" data-bar="ok">🍾 Dá para fazer</button><button class="chip bar-chip ${rcBarMode === 'one' ? 'on' : ''}" data-bar="one">🛒 Falta só 1 bebida</button>` : '')
    + (!isBar && usedTags.length ?[['', 'Todas'], ...usedTags.map((t) => [t, `${RC_TAGS[t]} ${t}`])]
      .map(([k, v]) => `<button class="chip ${rcTagFilter === k ? 'on' : ''}" data-tag="${esc(k)}">${esc(v)}</button>`).join('') : '');
  // Nos drinks, o filtro por bebida é uma caixa de seleção (como a de estilos)
  const tsel = $('#rcTagSel');
  tsel.hidden = !isBar;
  if (isBar) {
    tsel.innerHTML = '<option value="">Todas as bebidas</option>' + usedTags.map((t) => `<option value="${esc(t)}">${RC_TAGS[t]} ${esc(t)}</option>`).join('');
    tsel.value = rcTagFilter;
  }
  const q = xNorm($('#rcSearch').value.trim());
  const miss = new Map(); // id do drink -> bebidas que faltam
  const list = all
    .filter((e) => {
      if (!rcBarMode) return true;
      const m = barNeeds(e.book, stock).filter((n) => !n.ok).map((n) => n.label);
      miss.set(e.book.id, m);
      return rcBarMode === 'ok' ? m.length === 0 : m.length === 1;
    })
    .filter((e) => !sel.value || e.book.cat === sel.value)
    .filter((e) => !rcTagFilter || rcTagsOf(e.book).includes(rcTagFilter))
    .filter((e) => !q || xNorm(`${e.book.title} ${e.book.ingr} ${e.book.cat} ${rcTagsOf(e.book).join(' ')}`).includes(q))
    .sort((a, b) => (favs.has(b.book.id) ? 1 : 0) - (favs.has(a.book.id) ? 1 : 0) || String(a.book.title).localeCompare(String(b.book.title), 'pt'));
  $('#rcGrid').innerHTML = list.map((e) => {
    const b = e.book, meta = [b.time && `⏱ ${esc(b.time)}`, b.serves && `🍽 ${esc(b.serves)}`].filter(Boolean).join(' · ');
    return `<button class="rc-card ${favs.has(b.id) ? 'fav' : ''}" data-act="rc-open" data-id="${esc(b.id)}"${favs.has(b.id) ? ' aria-label="Favorito: ' + esc(b.title) + '"' : ''}>${favs.has(b.id) ? '<span class="rc-star" aria-hidden="true">★</span>' : ''}
      ${b.photo ? `<img class="rc-photo" src="${esc(b.photo)}" alt="" loading="lazy">` : `<span class="rc-photo rc-ph">${RC.store === 'drinks' ? RC_TAGS[rcTagsOf(b)[0]] || RC.ph : RC_CATS[b.cat] || RC.ph}</span>`}
      <strong>${esc(b.title)}</strong>${meta ? `<small>${meta}</small>` : ''}${rcTagsOf(b).length ? `<small class="rc-tagline">${rcTagsOf(b).map((t) => RC_TAGS[t] + ' ' + esc(t)).join(' · ')}</small>` : ''}${rcBarMode === 'one' ? `<small class="rc-miss">🛒 Falta: ${esc((miss.get(b.id) || [])[0] || '')}</small>` : ''}</button>`;
  }).join('');
  const term = $('#rcSearch').value.trim(), tq = encodeURIComponent(term);
  $('#rcWeb').innerHTML = `<span>${term ? `Procurar “${esc(term)}” em:` : 'Procurar receitas em:'}</span>` + RC_SITES.map(([n, home, s]) =>
    `<a href="${esc(term || RC.webQ ? s + encodeURIComponent(RC.webQ) + tq : home)}" target="_blank" rel="noopener">${esc(n)} ↗</a>`).join('');
  $('#rcWeb').style.display = RC.store === 'drinks' ? 'none' : ''; // nos drinks não aparece a busca em sites
  const empty = $('#rcEmpty');
  empty.hidden = list.length > 0;
  empty.textContent = rcBarMode && !stock.length ? 'Seu bar ainda está vazio. Toque em “🍾 Meu bar” e cadastre as garrafas que você tem.'
    : rcBarMode ? 'Nenhum drink com esse filtro. Tente tirar os outros filtros ou cadastre mais garrafas no bar.'
    : all.length ? 'Nada encontrado com essas palavras.' : `${profile} ainda não tem receitas. Toque em “+ Nova receita” para começar.`;
}

function recipeView(id) {
  roRcOpen = false; document.body.classList.remove('ro-edit');
  const e = rcAll()[id];
  const d = $('#xdlg');
  if (!e) { if (d.open) d.close(); return; }
  const b = e.book, link = safeUrl(b.link);
  const meta = [b.cat && `${RC_CATS[b.cat] || '🍽️'} ${esc(b.cat)}`, b.time && `⏱ ${esc(b.time)}`, b.serves && `🍽 ${esc(b.serves)}`].filter(Boolean).join(' · ');
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    ${b.photo ? `<img class="rc-big" src="${esc(b.photo)}" alt="">` : ''}
    <h2>${esc(b.title)}</h2>
    ${meta ? `<p class="muted">${meta}</p>` : ''}
    ${rcTagsOf(b).length ? `<p class="rc-tagrow">${rcTagPills(b)}</p>` : ''}
    ${barCheckHtml(b)}
    <h3>Ingredientes</h3>
    ${xLines(b.ingr).length ? `<ul class="rc-ingr">${xLines(b.ingr).map((l) => `<li><label><input type="checkbox"> <span>${esc(l)}</span></label></li>`).join('')}</ul>` : '<p class="muted">Sem ingredientes anotados.</p>'}
    <h3>Modo de preparo</h3>
    ${xLines(b.steps).length ? `<ol class="rc-steps">${xLines(b.steps).map((l) => `<li>${esc(l)}</li>`).join('')}</ol>` : '<p class="muted">Sem modo de preparo anotado.</p>'}
    ${rcNutriHtml(b)}
    ${b.notes ? `<h3>Observações</h3><p class="rc-notes">${esc(b.notes)}</p>` : ''}
    ${link ? `<p><a href="${esc(link)}" target="_blank" rel="noopener">🔗 Abrir o link da receita</a></p>` : ''}
    <div class="pick-actions">${xLoad(RC.store)[id] ? `<button class="btn" data-act="rc-del">${RC.store === 'drinks' && DRINKS_MAP[id] ? '↩ Voltar ao original' : '🗑 Excluir'}</button>` : ''}<button class="btn primary" data-act="rc-edit">✎ Editar</button><button class="btn primary rc-hold" type="button" data-hold-id="${esc(id)}">✎ Editar <small>segure 2 s</small></button></div>
  </div>`;
  if (!d.open) openDlg(d);
  d.scrollTop = 0;
}

// Tabela nutricional (por porção): uma linha por item, "Nome: valor". Linha sem dois-pontos vira nota.
function rcNutriHtml(b) {
  const rows = xLines(b.nutri);
  if (!rows.length) return '';
  return `<h3>Tabela nutricional <small class="rc-nutri-sub">por porção · estimativa</small></h3><table class="rc-nutri"><tbody>${rows.map((l) => {
    const i = l.indexOf(':');
    return i > 0 ? `<tr><th scope="row">${esc(l.slice(0, i).trim())}</th><td>${esc(l.slice(i + 1).trim())}</td></tr>` : `<tr><td colspan="2" class="rc-nutri-note">${esc(l)}</td></tr>`;
  }).join('')}</tbody></table>`;
}

function recipeForm(id) {
  const e = id ? rcAll()[id] : null, b = e ? e.book : {};
  rcDraft = { id: id || '', photo: b.photo || '' };
  const d = $('#xdlg');
  d.dataset.editing = '1';
  d.innerHTML = `<div class="x-box" data-id="${esc(id || '')}">
    <button class="close" data-act="${id ? 'rc-cancel' : 'close'}" aria-label="Fechar">✕</button>
    <h2>${id ? RC.formEdit : RC.formNew}</h2>
    ${id ? '' : `<div class="field rc-import">Tem o link da receita? <small>cole aqui e toque em Buscar: o app preenche o que conseguir</small>
      <div class="rc-import-row"><input id="rcF-url" type="url" inputmode="url" placeholder="https://…"><button class="btn primary" type="button" data-act="rc-import">Buscar</button></div>
      <small id="rcF-importMsg"></small></div>`}
    <label class="field">Nome da receita<input id="rcF-title" type="text" maxlength="120" value="${esc(b.title || '')}" placeholder="${RC.titlePh}"></label>
    <div class="field">Foto
      <div class="rc-photo-row"><span id="rcF-prev"></span>
        <button class="btn" type="button" data-act="rc-photo">📷 Escolher foto</button>
        <button class="btn ghost" type="button" data-act="rc-photo-del" id="rcF-photoDel">Remover foto</button></div></div>
    <div class="x-cols">
      <label class="field">${RC.catLabel}<select id="rcF-cat"><option value="">${RC.noCat}</option>${Object.keys(RC_CATS).map((c) => `<option value="${esc(c)}" ${b.cat === c ? 'selected' : ''}>${RC_CATS[c]} ${esc(c)}</option>`).join('')}</select></label>
      <label class="field">Tempo<input id="rcF-time" type="text" maxlength="30" value="${esc(b.time || '')}" placeholder="Ex.: 40 min"></label>
      <label class="field">Porções<input id="rcF-serves" type="text" maxlength="30" value="${esc(b.serves || '')}" placeholder="Ex.: 8 fatias"></label>
    </div>
    <div class="field">${RC.tagLabel} <small>marque quantas quiser</small>
      <div class="rc-tagpick">${Object.keys(RC_TAGS).map((t) => `<label><input type="checkbox" name="rcF-tag" value="${esc(t)}" ${rcTagsOf(b).includes(t) ? 'checked' : ''}><span>${RC_TAGS[t]} ${esc(t)}</span></label>`).join('')}</div></div>
    <label class="field">Ingredientes <small>um por linha</small><textarea id="rcF-ingr" rows="7" placeholder="3 cenouras médias&#10;4 ovos&#10;2 xícaras de açúcar">${esc(b.ingr || '')}</textarea></label>
    <label class="field">Modo de preparo <small>um passo por linha</small><textarea id="rcF-steps" rows="7" placeholder="Bata as cenouras com os ovos e o óleo.&#10;Misture os secos.&#10;Asse por 40 minutos.">${esc(b.steps || '')}</textarea></label>
    <label class="field">Tabela nutricional <small>opcional, por porção: um item por linha, como “Calorias: 320 kcal”</small><textarea id="rcF-nutri" rows="4" placeholder="Porção: 1 fatia (80 g)&#10;Calorias: 320 kcal&#10;Proteínas: 12 g">${esc(b.nutri || '')}</textarea></label>
    <label class="field">Observações <small>opcional</small><textarea id="rcF-notes" rows="2">${esc(b.notes || '')}</textarea></label>
    <label class="field">Link <small>opcional (site ou vídeo de onde veio)</small><input id="rcF-link" type="url" value="${esc(b.link || '')}" placeholder="https://…"></label>
    <div class="pick-actions"><button class="btn" data-act="${id ? 'rc-cancel' : 'close'}">Cancelar</button><button class="btn primary" data-act="rc-save">${RC.saveBtn}</button></div>
  </div>`;
  paintDraftPhoto();
  if (!d.open) openDlg(d);
  d.scrollTop = 0;
}
function paintDraftPhoto() {
  const p = $('#rcF-prev');
  if (!p || !rcDraft) return;
  p.innerHTML = rcDraft.photo ? `<img src="${esc(rcDraft.photo)}" alt="">` : '';
  $('#rcF-photoDel').hidden = !rcDraft.photo;
}
function recipeSave() {
  const title = $('#rcF-title').value.trim();
  if (!title) { toast(RC.needName); $('#rcF-title').focus(); return; }
  const all = xLoad(RC.store), now = Date.now();
  const id = rcDraft.id || xId('rc'), old = all[id];
  all[id] = {
    ...(old || { addedAt: now }),
    book: { id, kind: 'recipe', title, photo: rcDraft.photo || '', cat: $('#rcF-cat').value, tags: $$('[name="rcF-tag"]:checked').map((c) => c.value), time: $('#rcF-time').value.trim(), serves: $('#rcF-serves').value.trim(),
      ingr: $('#rcF-ingr').value.trim(), steps: $('#rcF-steps').value.trim(), nutri: $('#rcF-nutri').value.trim(), notes: $('#rcF-notes').value.trim(), link: $('#rcF-link').value.trim() },
    updatedAt: now,
  };
  if (!xSave(RC.store, all)) return;
  rcDraft = null;
  renderRecipes();
  recipeView(id);
  toast(RC.saved);
}
/* ---------- Receita por link: lê a ficha que o próprio site publica (JSON-LD "Recipe") ---------- */
const RC_PROXIES = [
  (u) => 'https://leitor-receitas.marcoecasagrande.workers.dev/?url=' + encodeURIComponent(u), // leitor próprio (Cloudflare)
  (u) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
  (u) => 'https://corsproxy.io/?url=' + encodeURIComponent(u),
  (u) => 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u),
];
const rcPlain = (s) => new DOMParser().parseFromString(String(s == null ? '' : s), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
function rcDuration(iso) {
  const t = String(iso || '').toUpperCase().split('T')[1] || '';
  let m = (+(/(\d+)H/.exec(t) || [])[1] || 0) * 60 + (+(/(\d+)M/.exec(t) || [])[1] || 0);
  if (!m) return '';
  const h = Math.floor(m / 60); m %= 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}
function rcSteps(v, out = []) {
  if (!v) return out;
  if (typeof v === 'string') {
    const doc = new DOMParser().parseFromString(v.replace(/<\/(p|li|div)>|<br\s*\/?>/gi, '\n'), 'text/html');
    doc.body.textContent.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach((l) => out.push(l));
  } else if (Array.isArray(v)) v.forEach((x) => rcSteps(x, out));
  else if (typeof v === 'object') rcSteps(v.itemListElement || v.text || v.name, out);
  return out;
}
function rcImage(v) {
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return rcImage(v[0]);
  return rcImage(v.url || v.contentUrl);
}
function rcParsePage(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const meta = (p) => { const m = doc.querySelector(`meta[property="${p}"], meta[name="${p}"]`); return m ? (m.getAttribute('content') || '').trim() : ''; };
  let rec = null;
  const walk = (o) => {
    if (!o || rec) return;
    if (Array.isArray(o)) return o.forEach(walk);
    if (typeof o !== 'object') return;
    if ([].concat(o['@type'] || []).includes('Recipe')) { rec = o; return; }
    walk(o['@graph']);
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { walk(JSON.parse(s.textContent)); } catch {} });
  const r = rec || {};
  const yieldV = [].concat(r.recipeYield || [])[0];
  return {
    full: !!rec,
    title: rcPlain(r.name || meta('og:title')).slice(0, 120),
    photo: safeUrl(rcImage(r.image) || meta('og:image')) || '',
    time: rcDuration(r.totalTime) || rcDuration(r.cookTime) || rcDuration(r.prepTime),
    serves: yieldV == null ? '' : (/^\d+$/.test(String(yieldV).trim()) ? `${String(yieldV).trim()} porções` : rcPlain(yieldV)).slice(0, 30),
    ingr: [].concat(r.recipeIngredient || r.ingredients || []).map(rcPlain).filter(Boolean),
    steps: rcSteps(r.recipeInstructions),
  };
}
async function recipeImport() {
  const inp = $('#rcF-url'), msg = $('#rcF-importMsg');
  if (!inp || !rcDraft) return;
  const url = safeUrl(inp.value.trim());
  if (!url || !/^https?:/i.test(url)) { msg.textContent = 'Cole o endereço completo da receita (começa com https://).'; inp.focus(); return; }
  const btn = $('[data-act="rc-import"]');
  btn.disabled = true; msg.textContent = 'Buscando a receita…';
  let best = null;
  for (const p of RC_PROXIES) {
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(p(url), { signal: ctl.signal });
      const html = res.ok ? await res.text() : '';
      clearTimeout(timer);
      if (!html) continue;
      const got = rcParsePage(html);
      if (got.full && got.ingr.length) { best = got; break; }
      if (!best && got.title) best = got;
    } catch {}
  }
  if (!$('#rcF-url') || !rcDraft) return;   // a janela foi fechada enquanto buscava
  btn.disabled = false;
  $('#rcF-link').value = url;
  if (!best) { msg.textContent = 'Não consegui ler esse site. O link ficou guardado no fim da ficha: preencha o resto à mão.'; return; }
  const put = (sel, v) => { if (v) $(sel).value = v; };
  put('#rcF-title', best.title); put('#rcF-time', best.time); put('#rcF-serves', best.serves);
  put('#rcF-ingr', best.ingr.join('\n')); put('#rcF-steps', best.steps.join('\n'));
  if (best.photo) { rcDraft.photo = best.photo; paintDraftPhoto(); }
  msg.textContent = best.full && best.ingr.length
    ? 'Pronto! Confira, marque a categoria e a classificação e toque em Salvar receita.'
    : 'Esse site só deixou pegar o nome e a foto. Complete os ingredientes e o preparo à mão.';
}

async function recipePhoto(file) {
  if (!file || !rcDraft) return;
  try {
    let src;
    try { src = await createImageBitmap(file); }
    catch {
      src = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = URL.createObjectURL(file); });
    }
    const w0 = src.width, h0 = src.height, k = Math.min(1, 560 / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    rcDraft.photo = c.toDataURL('image/jpeg', 0.72);
    paintDraftPhoto();
  } catch { toast('Não consegui abrir essa imagem.'); }
}

/* ---------- Meu bar: as garrafas que a pessoa tem (dentro dos Drinks) ---------- */
// [tipo, emoji, como reconhecer no nome da garrafa ou na linha de ingrediente (texto sem acento, minúsculo)]
const BAR_KINDS = [
  ['Cachaça', '🎋', /cachaca|\bpinga\b|ypioca|velho barreiro|\bpitu\b|sagatiba|seleta/],
  ['Vodka', '🍸', /vodka|vodca|absolut|smirnoff|orloff|ciroc|grey goose|stolichnaya|ketel one/],
  ['Gin', '🌿', /\bgin\b|tanqueray|beefeater|bombay|gordon|hendrick|seagers/],
  ['Rum', '🏝️', /\brum\b|bacardi|havana club|montilla|captain morgan/],
  ['Tequila', '🌵', /tequila|mezcal|jose cuervo|el jimador/],
  ['Whisky', '🥃', /whisky|whiskey|bourbon|uisque|scotch|johnnie walker|red label|black label|jack daniel|chivas|ballantine|jameson|old parr|passport|white horse|buchanan|jim beam/],
  ['Conhaque', '🍇', /conhaque|brandy|cognac|dreher|domecq|hennessy|macieira/],
  ['Pisco', '🍋', /\bpisco\b/],
  ['Saquê', '🍶', /\bsaque\b|\bsake\b/],
  ['Vinho do Porto', '🍷', /vinho do porto|\bporto\b/],
  ['Vinho tinto', '🍷', /vinho tinto/],
  ['Vinho branco', '🥂', /vinho branco/],
  ['Vinho rosé', '🌸', /vinho rose/],
  ['Espumante', '🍾', /espumante|prosecco|champanhe|champagne|chandon/],
  ['Cerveja', '🍺', /cerveja|heineken|brahma|\bskol\b|stella artois|budweiser|corona|amstel|spaten/],
  ['Licor de laranja', '🍊', /licor de laranja|cointreau|triple sec|curacau|curacao|grand marnier/],
  ['Licor de café', '☕', /licor de cafe|kahlua|tia maria/],
  ['Licor cremoso irlandês', '🥛', /cremoso irlandes|creme irlandes|irish cream|baileys/],
  ['Amaretto', '🌰', /amaretto|disaronno/],
  ['Licor de cacau', '🍫', /licor de (cacau|chocolate)/],
  ['Licor de pêssego', '🍑', /licor de pessego|peach/],
  ['Licor de cereja', '🍒', /licor de cereja|maraschino/],
  ['Licor de cassis', '🫐', /cassis/],
  ['Licor de amora', '🫐', /licor de amora/],
  ['Licor 43', '🍮', /licor 43|licor de baunilha/],
  ['Licor de flor de sabugueiro', '🌼', /sabugueiro|st\.? ?germain/],
  ['Campari (bitter vermelho)', '🔴', /campari|bitter vermelho/],
  ['Aperol', '🟠', /aperol/],
  ['Vermute tinto', '🍒', /vermute (tinto|doce|rosso)|martini rosso|cinzano rosso|carpano/],
  ['Vermute seco', '🫒', /vermute (seco|branco|dry)|martini (bianco|extra dry)|noilly/],
  ['Xarope de açúcar', '🍯', /xarope de acucar|xarope simples|simple syrup|acucar liquido/],
  ['Bitter aromático', '💧', /bitter aromatico|angostura|peychaud/],
  ['Limoncello', '🍋', /limoncello|licor de limao/],
  ['Outra bebida', '🍶', null],
];
// Sugestões que aparecem ao digitar o nome da garrafa no bar
const BAR_SUGGEST = `Cachaça 51|Cachaça Ypióca Prata|Cachaça Ypióca Ouro|Cachaça Velho Barreiro|Cachaça Pitú|Cachaça Sagatiba|Cachaça Seleta|Cachaça Salinas|Cachaça Leblon|Cachaça Weber Haus
Vodka Absolut|Vodka Smirnoff|Vodka Orloff|Vodka Cîroc|Vodka Grey Goose|Vodka Stolichnaya|Vodka Ketel One|Vodka Belvedere|Vodka Skyy|Vodka Finlandia
Gin Tanqueray|Gin Tanqueray Ten|Gin Beefeater|Gin Bombay Sapphire|Gin Gordon's|Gin Hendrick's|Gin Seagers|Gin Rock's|Gin Amázzoni|Gin Yvy|Gin Bulldog|Gin Monkey 47|Gin Larios
Rum Bacardi Carta Blanca|Rum Bacardi Carta Oro|Rum Havana Club 3 anos|Rum Havana Club 7 anos|Rum Montilla|Rum Captain Morgan|Rum Malibu (coco)|Rum Zacapa|Rum Diplomático
Tequila José Cuervo Especial|Tequila José Cuervo Silver|Tequila El Jimador|Tequila Patrón Silver|Tequila Don Julio|Tequila Olmeca|Mezcal
Whisky Johnnie Walker Red Label|Whisky Johnnie Walker Black Label|Whisky Johnnie Walker Double Black|Whisky Johnnie Walker Gold Label|Whisky Jack Daniel's|Whisky Jack Daniel's Honey|Whisky Chivas Regal 12|Whisky Ballantine's|Whisky Jameson|Whisky Old Parr|Whisky Passport|Whisky White Horse|Whisky Buchanan's|Whisky Jim Beam (bourbon)|Whisky Maker's Mark (bourbon)|Whisky Bulleit (bourbon)|Whisky Wild Turkey (bourbon)|Whisky Glenfiddich|Whisky Glenlivet|Whisky Macallan|Whisky Laphroaig (defumado)
Conhaque Dreher|Conhaque Domecq|Conhaque Hennessy|Conhaque Macieira|Conhaque Rémy Martin
Pisco|Saquê|Vinho do Porto|Vinho tinto|Vinho branco|Vinho rosé|Espumante brut|Prosecco|Espumante Chandon|Champagne
Cerveja pilsen|Cerveja Heineken|Cerveja Stella Artois|Cerveja Corona
Licor de laranja Cointreau|Licor de laranja Triple Sec|Licor de laranja Grand Marnier|Licor Curaçau Blue|Licor de café Kahlúa|Licor de café Tia Maria|Licor cremoso irlandês Baileys|Amaretto Disaronno|Amaretto|Licor de cacau|Licor de pêssego|Licor de cereja Maraschino|Licor de cassis|Licor de amora|Licor 43|Licor de flor de sabugueiro St-Germain|Licor Frangelico (avelã)|Licor Drambuie|Licor Jägermeister|Licor de menta|Limoncello|Licor Chartreuse|Licor Bénédictine|Licor Midori (melão)|Licor Stock
Campari|Aperol|Cynar|Fernet Branca|Vermute tinto Martini Rosso|Vermute tinto Carpano|Vermute tinto Cinzano Rosso|Vermute seco Martini Extra Dry|Vermute seco Noilly Prat|Vermute Martini Bianco
Xarope de açúcar|Xarope simples|Xarope de romã (grenadine)|Xarope de amêndoas (orgeat)|Xarope de framboesa|Bitter aromático Angostura|Bitter aromático Peychaud's|Bitter de laranja
Absinto|Steinhäger|Jurupinga|Catuaba|Soju|Sambuca|Grappa`.split(/[|\n]/);
const BAR_ICON = Object.fromEntries(BAR_KINDS.map(([k, i]) => [k, i]));
const barKinds = (text) => { const t = xNorm(text); return BAR_KINDS.filter(([, , re]) => re && re.test(t)).map(([k]) => k); };
const barAll = () => Object.values(xLoad('bar')).filter((e) => e && e.book);
const barStock = () => barAll().filter((e) => e.have !== false);
// O que o drink pede de bebida, linha por linha, e se o bar tem (numa linha "X ou Y", basta ter uma delas)
function barNeeds(b, stock) {
  const kindsHave = new Set(stock.map((e) => e.book.type));
  const names = stock.map((e) => xNorm(e.book.title).trim()).filter((n) => n.length >= 4);
  const out = [];
  xLines(b.ingr).forEach((line) => {
    const t = xNorm(line);
    if (/opcional|\(ou xarope\)/.test(t)) return;
    const kinds = barKinds(line);
    if (!kinds.length && !/\blicor\b/.test(t)) return;
    const label = kinds.length ? kinds.join(' ou ') : line.replace(/^[\d\s.,/½¼¾-]+(ml|g|doses?|colher(es)?( de)?( \([^)]*\))?)?( de)? /i, '');
    out.push({ label, ok: kinds.some((k) => kindsHave.has(k)) || names.some((n) => t.includes(n)) });
  });
  return out;
}
function barCheckHtml(b) {
  if (RC.store !== 'drinks') return '';
  const stock = barStock();
  if (!stock.length) return '';
  const needs = barNeeds(b, stock);
  if (!needs.length) return '';
  const miss = needs.filter((n) => !n.ok).length;
  return `<p class="bar-check ${miss ? '' : 'all'}"><strong>🍾 No seu bar:</strong> ${needs.map((n) => `<span class="${n.ok ? 'ok' : 'no'}">${n.ok ? '✓' : '✗'} ${esc(n.label)}</span>`).join(' ')}</p>`;
}
const barSearching = new Set(); // garrafas com a busca de foto em andamento
function barView() {
  const d = $('#xdlg'), all = barAll().sort((a, b) => String(a.book.title).localeCompare(String(b.book.title), 'pt'));
  const have = all.filter((e) => e.have !== false), out = all.filter((e) => e.have === false);
  const row = (e) => {
    const b = e.book;
    return `<div class="bar-row ${e.have === false ? 'off' : ''}" data-id="${esc(b.id)}">
      ${b.photo ? `<img class="bar-thumb" src="${esc(b.photo)}" alt="" loading="lazy">` : `<span class="bar-thumb bar-ph">${barSearching.has(b.id) ? '🔎' : BAR_ICON[b.type] || '🍶'}</span>`}
      <span class="bar-name"><strong>${esc(b.title)}</strong><small>${BAR_ICON[b.type] || '🍶'} ${esc(b.type || 'Outra bebida')}${barSearching.has(b.id) ? ' · procurando a foto…' : ''}</small></span>
      ${e.have === false ? '<button class="btn" data-act="bar-toggle">✓ Comprei</button>' : '<button class="btn bar-out" data-act="bar-out" title="Segure 2 segundos">Acabou</button>'}
      <button class="mt-edit" data-act="bar-edit" aria-label="Editar garrafa" title="Editar">✎</button>
    </div>`;
  };
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box bar-box">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>🍾 Meu bar</h2>
    <p class="muted small">Cadastre as garrafas que você tem: o app procura a foto e descobre o tipo. Para usar a sua foto (galeria ou câmera), toque em 📷. Quando uma acabar, toque em “Acabou”.</p>
    <div class="rc-import-row bar-add"><input id="barF-name" type="text" maxlength="80" placeholder="Comece a digitar: gin, whisky…" aria-label="Nome da garrafa" list="barSug" autocomplete="off"><datalist id="barSug">${BAR_SUGGEST.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist><button class="btn primary" type="button" data-act="bar-add">Adicionar</button><button class="btn bar-cam" type="button" data-act="bar-add-photo" aria-label="Adicionar com a minha foto (galeria ou câmera)" title="Adicionar com a minha foto">📷</button></div>
    <h3>Tenho${have.length ? ` (${have.length})` : ''}</h3>
    ${have.length ? `<div class="bar-list">${have.map(row).join('')}</div>` : '<p class="muted">Nenhuma garrafa cadastrada ainda.</p>'}
    ${out.length ? `<h3>Acabou (${out.length}) <small class="muted">· lista de compras</small></h3><div class="bar-list">${out.map(row).join('')}</div>` : ''}
    <div class="pick-actions"><button class="btn primary" data-act="bar-filter">Ver drinks que dá para fazer</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}
const barRefresh = () => { renderRecipes(); if ($('.bar-box') && !$('#xdlg').dataset.editing) barView(); };
function barChange(id, fn) {
  const all = xLoad('bar'), e = all[id];
  if (!e) return false;
  fn(e, all);
  if (all[id]) e.updatedAt = Date.now();
  return xSave('bar', all);
}
// Procura fotos da garrafa: Open Food Facts (fotos de produtos) e, se faltar, Wikimedia Commons
async function barFindPhotos(name) {
  const get = async (url) => {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 9000);
    try { const r = await fetch(url, { signal: ctl.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(timer); }
  };
  const q = encodeURIComponent(name), out = [];
  const [off, com] = await Promise.all([
    get('https://search.openfoodfacts.org/search?page_size=8&fields=product_name,image_front_url&q=' + q),
    get('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=330&gsrsearch=' + encodeURIComponent(name + ' bottle')),
  ]);
  ((off && off.hits) || []).slice(0, 5).forEach((p) => { const u = safeUrl(p.image_front_url); if (u) out.push(u); });
  Object.values((com && com.query && com.query.pages) || {}).sort((a, b) => a.index - b.index).forEach((p) => {
    const i = (p.imageinfo || [])[0];
    if (i && /jpeg|png|webp/.test(i.mime || '') && safeUrl(i.thumburl)) out.push(i.thumburl);
  });
  return [...new Set(out)].slice(0, 9);
}
async function barAdd() {
  const inp = $('#barF-name'), name = inp ? inp.value.trim() : '';
  if (!name) { toast('Escreva o nome da garrafa.'); if (inp) inp.focus(); return; }
  const all = xLoad('bar'), now = Date.now(), id = xId('bt');
  all[id] = { addedAt: now, updatedAt: now, have: true, book: { id, kind: 'bottle', title: name, type: barKinds(name)[0] || 'Outra bebida', photo: '' } };
  if (!xSave('bar', all)) return;
  barSearching.add(id);
  barRefresh();
  const again = $('#barF-name'); if (again) again.focus();
  const found = await barFindPhotos(name);
  barSearching.delete(id);
  if (found[0]) barChange(id, (e) => { if (!e.book.photo) e.book.photo = found[0]; });
  barRefresh();
}
// Garrafa nova já com a foto da pessoa (galeria ou câmera)
function barAddPhoto() {
  const box = $('#barF-name'), name = box ? box.value.trim() : '';
  if (!name) { toast('Escreva o nome da garrafa primeiro.'); if (box) box.focus(); return; }
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files[0], img = new Image(), url = f ? URL.createObjectURL(f) : '';
    if (!f) return;
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const all = xLoad('bar'), now = Date.now(), id = xId('bt');
      all[id] = { addedAt: now, updatedAt: now, have: true, book: { id, kind: 'bottle', title: name, type: barKinds(name)[0] || 'Outra bebida', photo: c.toDataURL('image/jpeg', 0.75) } };
      if (!xSave('bar', all)) return;
      barRefresh();
      toast('Garrafa adicionada com a sua foto');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui abrir essa foto.'); };
    img.src = url;
  };
  photoSource(inp);
}
function barForm(id) {
  const e = xLoad('bar')[id];
  if (!e) return;
  const b = e.book, d = $('#xdlg');
  rcDraft = { id, photo: b.photo || '' };
  d.dataset.editing = '1';
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="bar-open" aria-label="Fechar">✕</button>
    <h2>Editar garrafa</h2>
    <label class="field">Nome<input id="barF-title" type="text" maxlength="80" value="${esc(b.title)}"></label>
    <label class="field">Tipo de bebida <small>é o que liga a garrafa às receitas</small><select id="barF-type">${BAR_KINDS.map(([k, i]) => `<option value="${esc(k)}" ${b.type === k ? 'selected' : ''}>${i} ${esc(k)}</option>`).join('')}</select></label>
    <div class="field">Foto
      <div class="rc-photo-row"><span id="rcF-prev" class="bar-prev"></span>
        <button class="btn" type="button" data-act="bar-find">🔎 Procurar foto</button>
        <button class="btn" type="button" data-act="rc-photo">📷 Usar minha foto</button>
        <button class="btn ghost" type="button" data-act="rc-photo-del" id="rcF-photoDel">Remover foto</button></div>
      <div id="barF-cands" class="bar-cands"></div></div>
    <div class="pick-actions"><button class="btn" data-act="bar-del">🗑 Excluir</button><button class="btn" data-act="bar-open">Cancelar</button><button class="btn primary" data-act="bar-save">Salvar</button></div>
  </div>`;
  paintDraftPhoto();
  d.scrollTop = 0;
}
async function barFindUi() {
  const box = $('#barF-cands'), name = $('#barF-title') ? $('#barF-title').value.trim() : '';
  if (!box || !name) return;
  box.innerHTML = '<small class="muted">Procurando fotos…</small>';
  const found = await barFindPhotos(name);
  if (!$('#barF-cands')) return;
  $('#barF-cands').innerHTML = found.length ? '<small class="muted">Toque na foto certa:</small>' + found.map((u) => `<button type="button" class="bar-cand" data-act="bar-pick" data-u="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join('')
    : '<small class="muted">Não achei foto com esse nome. Tente um nome mais simples ou use “📷 Usar minha foto”.</small>';
}
function barSave(id) {
  const title = $('#barF-title').value.trim();
  if (!title) { toast('Escreva o nome da garrafa.'); return; }
  const photo = rcDraft ? rcDraft.photo : '';
  if (!barChange(id, (e) => { e.book = { ...e.book, title, type: $('#barF-type').value, photo }; })) return;
  rcDraft = null;
  renderRecipes(); barView();
  toast('Garrafa salva');
}

/* ---------- Metas livres ---------- */
const MT_CATS = { 'Estudos e profissão': '🎓', 'Família e relacionamentos': '💛', 'Saúde e desenvolvimento pessoal': '🌱', 'Espiritualidade / Mente': '🧘', 'Experiências e viagens': '✈️', 'Conquistas materiais': '💰' };
// Áreas fechadas ficam guardadas só neste aparelho (por pessoa)
const mtFoldKey = () => `moema.ui.metasFechadas.${profile}`;
const mtFolded = () => new Set(loadJSON(mtFoldKey(), []));
function mtFoldToggle(cat) {
  const f = mtFolded();
  if (f.has(cat)) f.delete(cat); else f.add(cat);
  try { localStorage.setItem(mtFoldKey(), JSON.stringify([...f])); } catch { /* sem espaço: só não lembra */ }
  renderGoalsX();
}
function renderGoalsX() {
  const all = Object.values(xLoad('metas')).filter((e) => e && e.book);
  $('#mtTitle').textContent = `Metas de ${profile}`;
  const done = all.filter((e) => e.done).length;
  $('#mtSummary').textContent = all.length ? `${done} de ${all.length} ${all.length === 1 ? 'meta concluída' : 'metas concluídas'}` : '';
  const today = new Date().toISOString().slice(0, 10);
  all.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || String(a.book.deadline || '9999').localeCompare(String(b.book.deadline || '9999')) || (a.addedAt || 0) - (b.addedAt || 0));
  const mtOrder = [...Object.keys(MT_CATS), ''], mtIdx = (e) => { const i = mtOrder.indexOf(e.book.cat || ''); return i < 0 ? mtOrder.length : i; };
  const grouped = all.some((e) => e.book.cat);
  if (grouped) all.sort((a, b) => mtIdx(a) - mtIdx(b)); // a ordenação é estável: dentro da área vale a ordem de cima
  let lastCat = null; const folded = mtFolded();
  $('#mtList').innerHTML = all.map((e) => {
    let head = '';
    if (grouped && (e.book.cat || '') !== lastCat) {
      lastCat = e.book.cat || '';
      const inCat = all.filter((x) => (x.book.cat || '') === lastCat);
      const shut = folded.has(lastCat);
      head = `<button class="mt-group ${shut ? 'shut' : ''}" data-act="mt-fold" data-cat="${esc(lastCat)}" aria-expanded="${shut ? 'false' : 'true'}"><span class="mt-arrow" aria-hidden="true">▾</span><span class="mt-gname">${lastCat ? `${MT_CATS[lastCat] || '🎯'} ${esc(lastCat)}` : '🎯 Outras metas'}</span><small>${inCat.filter((x) => x.done).length} de ${inCat.length}</small></button>`;
    }
    if (grouped && folded.has(e.book.cat || '')) return head;
    const b = e.book, t = Number(b.target) || 0, cur = Number(e.cur) || 0, pct = t ? Math.max(0, Math.min(100, Math.round((cur / t) * 100))) : 0;
    const dl = b.deadline ? b.deadline.split('-').reverse().join('/') : '';
    const late = b.deadline && !e.done && b.deadline < today;
    return `${head}<div class="mt-card ${e.done ? 'done' : ''}" data-id="${esc(b.id)}">
      <button class="mt-check" data-act="mt-done" aria-label="${e.done ? 'Desmarcar meta concluída' : 'Marcar meta como concluída'}" title="${e.done ? 'Concluída (toque para desmarcar)' : 'Marcar como concluída'}">${e.done ? '✓' : ''}</button>
      <div class="mt-body">
        <strong>${esc(b.title)}</strong>
        ${b.note ? `<p class="mt-note">${esc(b.note).replace(/\n/g, '<br>')}</p>` : ''}
        ${dl ? `<small class="${late ? 'late' : ''}">📅 até ${dl}${late ? ' (prazo vencido)' : ''}</small>` : ''}
        ${b.auto ? `<small class="mt-autoinfo">${mtAutoLabel(e)}</small>` : ''}
        ${t ? `<div class="mt-bar"><i style="width:${pct}%"></i></div>
        <div class="mt-prog"><span>${b.unit === 'R$' ? `R$ ${xFmt(cur)} de R$ ${xFmt(t)}` : `${xFmt(cur)} de ${xFmt(t)}${b.unit ? ' ' + esc(b.unit) : ''}`} · ${pct}%</span>
          <span class="mt-left">${cur >= t ? 'Meta alcançada' : `Faltam ${xFmt(Math.round((t - cur) * 100) / 100)}`}</span></div>
        <div class="mt-abate"><input class="mt-q" type="text" inputmode="decimal" placeholder="Quanto fez?" aria-label="Quantidade a abater"><button class="btn primary" data-act="mt-abate">Abater</button><button class="btn" data-act="mt-log">Histórico${(e.log || []).length ? ` (${e.log.length})` : ''}</button></div>` : ''}
      </div>
      <button class="mt-edit" data-act="mt-edit" aria-label="Editar meta" title="Editar">✎</button>
    </div>`;
  }).join('');
  const empty = $('#mtEmpty');
  empty.hidden = all.length > 0;
  empty.textContent = `${profile} ainda não tem metas. Toque em “+ Nova meta” para criar a primeira.`;
}
function goalForm(id) {
  const e = id ? xLoad('metas')[id] : null, b = e ? e.book : {};
  const d = $('#xdlg');
  d.dataset.editing = '1';
  d.innerHTML = `<div class="x-box" data-id="${esc(id || '')}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>${id ? 'Editar meta' : 'Nova meta'}</h2>
    <label class="field">Qual é a meta?<input id="mtF-title" type="text" maxlength="140" value="${esc(b.title || '')}" placeholder="Ex.: Ler 20 livros este ano"></label>
    <label class="field">Área <small>opcional</small><select id="mtF-cat"><option value="">Sem área</option>${Object.keys(MT_CATS).map((c) => `<option value="${esc(c)}"${b.cat === c ? ' selected' : ''}>${MT_CATS[c]} ${esc(c)}</option>`).join('')}</select></label>
    <label class="field">Detalhes <small>opcional</small><textarea id="mtF-note" rows="3" maxlength="800" placeholder="Passos, lembretes, o que faz parte da meta…">${esc(b.note || '')}</textarea></label>
    <div class="x-cols">
      <label class="field">Quantidade para alcançar <small>opcional</small><input id="mtF-target" type="text" inputmode="decimal" value="${b.target ? xFmt(b.target) : ''}" placeholder="Ex.: 20"></label>
      <label class="field">Unidade <small>opcional</small><input id="mtF-unit" type="text" maxlength="20" value="${esc(b.unit || '')}" placeholder="livros, km, R$…"></label>
      <label class="field">Já feito<input id="mtF-cur" type="text" inputmode="decimal" value="${e && e.cur ? xFmt(e.cur) : ''}" placeholder="0"></label>
    </div>
    <label class="field">Prazo <small>opcional</small><input id="mtF-deadline" type="date" value="${esc(b.deadline || '')}"></label>
    <div class="x-cols">
      <label class="field">Abater sozinho <small>opcional</small><select id="mtF-auto"><option value="">Não, eu mesmo abato</option><option value="treinos"${b.auto === 'treinos' ? ' selected' : ''}>🏋️ Pelo app Treinos Casagrande</option><option value="corridas"${b.auto === 'corridas' ? ' selected' : ''}>🏃 Pelas minhas corridas (Treinos Casagrande)</option><option value="livros"${b.auto === 'livros' ? ' selected' : ''}>📚 Pelos livros marcados como lidos</option></select></label>
      <label class="field">Contar a partir de <small>opcional</small><input id="mtF-from" type="date" value="${esc(b.autoFrom || '')}"></label>
    </div>
    <div class="x-cols" id="mtF-run"${b.auto === 'corridas' ? '' : ' hidden'}>
      <label class="field">Só corridas a partir de (km) <small>opcional</small><input id="mtF-runkm" type="text" inputmode="decimal" value="${b.runKm ? xFmt(b.runKm) : ''}" placeholder="Ex.: 10"></label>
      <label class="field">Com pace até (min:seg por km) <small>opcional</small><input id="mtF-runpace" type="text" maxlength="8" value="${b.runPace ? mtPace(b.runPace) : ''}" placeholder="Ex.: 4:50"></label>
    </div>
    <p class="muted small">Sem quantidade, a meta é só marcar como concluída. Com quantidade, vá abatendo aos poucos: digite quanto fez e toque em Abater. O Histórico guarda cada lançamento com a data.</p>
    <div class="pick-actions">${id ? '<button class="btn" data-act="mt-del">🗑 Excluir</button>' : ''}<button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="mt-save">Salvar meta</button></div>
  </div>`;
  $('#mtF-auto').addEventListener('change', (ev) => { $('#mtF-run').hidden = ev.target.value !== 'corridas'; });
  if (!d.open) openDlg(d);
}
function goalSave(id) {
  const title = $('#mtF-title').value.trim();
  if (!title) { toast('Escreva a meta.'); $('#mtF-title').focus(); return; }
  const all = xLoad('metas'), now = Date.now(), nid = id || xId('mt'), old = all[nid] || { addedAt: now };
  const target = Math.max(0, xNum($('#mtF-target').value) || 0), cur = Math.max(0, xNum($('#mtF-cur').value) || 0);
  const e = { ...old, book: { id: nid, kind: 'goal', title, cat: $('#mtF-cat').value, note: $('#mtF-note').value.trim(), target, unit: $('#mtF-unit').value.trim(), deadline: $('#mtF-deadline').value || '', auto: $('#mtF-auto').value, autoFrom: $('#mtF-from').value || '' }, cur, updatedAt: now };
  if (e.book.auto === 'corridas') {
    const km = Math.max(0, xNum($('#mtF-runkm').value) || 0), pm = $('#mtF-runpace').value.match(/(\d+)(?:\D+(\d+))?/), pace = pm ? (+pm[1]) * 60 + (+pm[2] || 0) : 0;
    if (km) e.book.runKm = km;
    if (pace) e.book.runPace = pace;
  }
  if (target && cur >= target && !e.done) { e.done = true; e.doneAt = now; }
  all[nid] = e;
  if (!xSave('metas', all)) return;
  renderGoalsX();
  $('#xdlg').close();
  toast('Meta salva');
  mtAutoSync(true);
}
function goalChange(id, fn) {
  const all = xLoad('metas'), e = all[id];
  if (!e) return;
  fn(e);
  e.updatedAt = Date.now();
  if (xSave('metas', all)) renderGoalsX();
}
function goalStep(id, d) {
  goalChange(id, (e) => {
    const t = Number(e.book.target) || 0, was = !!e.done;
    e.cur = Math.max(0, Math.round(((Number(e.cur) || 0) + d) * 100) / 100);
    if (t && e.cur >= t && !was) { e.done = true; e.doneAt = Date.now(); toast('🎉 Meta concluída!'); }
    else if (t && e.cur < t && was) { e.done = false; delete e.doneAt; }
  });
}
function goalAbate(id, raw, day) {
  const q = Math.round((xNum(raw) || 0) * 100) / 100;
  if (!(q > 0)) { toast('Digite quanto abater.'); return false; }
  const at = day ? new Date(day + 'T12:00').getTime() : Date.now();
  goalChange(id, (e) => {
    const t = Number(e.book.target) || 0;
    e.log = (e.log || []).concat({ at, q });
    e.cur = Math.round(((Number(e.cur) || 0) + q) * 100) / 100;
    if (t && e.cur >= t && !e.done) { e.done = true; e.doneAt = Date.now(); toast('🎉 Meta concluída!'); }
    else toast(`Abatido: ${xFmt(q)}${e.book.unit ? ' ' + e.book.unit : ''}`);
  });
  return true;
}
function goalLogDel(id, at, q) {
  goalChange(id, (e) => {
    const i = (e.log || []).findIndex((l) => String(l.at) === String(at) && String(l.q) === String(q));
    if (i < 0) return;
    const t = Number(e.book.target) || 0;
    e.cur = Math.max(0, Math.round(((Number(e.cur) || 0) - e.log[i].q) * 100) / 100);
    e.log = e.log.filter((_, k) => k !== i);
    if (t && e.cur < t && e.done) { e.done = false; delete e.doneAt; }
  });
}
function goalLog(id) {
  const e = xLoad('metas')[id];
  if (!e) return;
  const b = e.book, t = Number(b.target) || 0, cur = Number(e.cur) || 0, unit = b.unit ? ' ' + esc(b.unit) : '';
  const log = (e.log || []).slice().sort((x, y) => y.at - x.at);
  const base = Math.round((cur - log.reduce((s, l) => s + (Number(l.q) || 0), 0)) * 100) / 100;
  const d = $('#xdlg');
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>${esc(b.title)}</h2>
    <p class="muted">${xFmt(cur)} de ${xFmt(t)}${unit} · ${cur >= t ? 'meta alcançada' : `faltam ${xFmt(Math.round((t - cur) * 100) / 100)}`}</p>
    <div class="mt-abate"><input id="mtL-q" class="mt-q" type="text" inputmode="decimal" placeholder="Quanto fez?" aria-label="Quantidade a abater"><input id="mtL-day" type="date" aria-label="Data" value="${xToday()}" max="${xToday()}"><button class="btn primary" data-act="mt-abate-log">Abater</button></div>
    <h3>Histórico</h3>
    ${log.length || base > 0 ? `<ul class="mt-log">${log.map((l) => `<li><span>${new Date(l.at).toLocaleDateString('pt-BR')}</span><strong>${xFmt(l.q)}${unit}</strong>${l.src ? `<i title="Lançado sozinho">${l.src.startsWith('livro:') ? '📚' : l.src.startsWith('corrida:') ? '🏃' : '🏋️'}</i>` : ''}<button class="mt-edit" data-act="mt-log-del"${l.src ? ' hidden' : ''} data-at="${esc(String(l.at))}" data-q="${esc(String(l.q))}" aria-label="Apagar lançamento" title="Apagar lançamento">✕</button></li>`).join('')}${base > 0 ? `<li><span>Antes do histórico</span><strong>${xFmt(base)}${unit}</strong><i></i></li>` : ''}</ul>` : '<p class="muted">Nenhum lançamento ainda.</p>'}
    <div class="pick-actions"><button class="btn" data-act="close">Fechar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}
function xToday() { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

/* ---------- Medicamentos (a mesma lista para todos os aparelhos; cada pessoa tem a sua) ---------- */
const MD_PEOPLE = ['Marco', 'Moema', 'Alice', 'Cyndi', 'Zelda'];
const MD_PETS = { Cyndi: '🐶', Zelda: '🐶' }; // as duas são cachorras
const mdIcon = (p) => (MD_PETS[p] ? MD_PETS[p] + ' ' : '');
// Miniatura ao lado do nome: a foto guardada (a mesma dos perfis) ou, sem foto, o símbolo
const mdAvatar = (p) => { const src = localStorage.getItem('moema.foto.' + p) || ''; return src.startsWith('data:image/') ? `<img class="md-ava" src="${esc(src)}" alt="">` : mdIcon(p); };
const MD_WHO_KEY = 'moema.ui.medPessoa';
let mdWho = MD_PEOPLE.includes(localStorage.getItem(MD_WHO_KEY)) ? localStorage.getItem(MD_WHO_KEY) : (MD_PEOPLE.includes(profile) ? profile : MD_PEOPLE[0]);
const mdKey = (p = mdWho) => `moema.lista.v1.medicamentos.${p}`;
const mdLoad = (p = mdWho) => loadJSON(mdKey(p), {});
function mdSave(obj) {
  try { localStorage.setItem(mdKey(), JSON.stringify(obj)); return true; }
  catch { toast('Sem espaço neste aparelho para salvar.'); return false; }
}
function renderMeds() {
  $('#mdTitle').textContent = `Medicamentos de ${mdIcon(mdWho)}${mdWho}`;
  const late = new Set(vacAlerts().filter((a) => a.n < 0).map((a) => a.p));
  vacBtnPaint();
  $('#mdPeople').innerHTML = MD_PEOPLE.map((p) => {
    const n = Object.values(mdLoad(p)).filter((e) => e && e.book).length;
    return `<button class="chip ${p === mdWho ? 'on' : ''}" data-act="md-who" data-p="${esc(p)}">${mdAvatar(p)}${esc(p)}${n ? ` (${n})` : ''}${late.has(p) ? ' <span class="vac-dot" title="Vacina vencida">⚠️</span>' : ''}</button>`;
  }).join('');
  const all = Object.values(mdLoad()).filter((e) => e && e.book)
    .sort((a, b) => String(a.book.title).localeCompare(String(b.book.title), 'pt'));
  $('#mdList').innerHTML = all.map((e) => {
    const b = e.book, tm = mdTimes(b.times), line = [b.dose && `🥄 ${esc(b.dose)}`, tm.length && `⏰ ${tm.join(', ')}` + (MD_REPS[b.rep] ? ` (${MD_REPS[b.rep][0].toLowerCase()})` : ''), b.when && esc(b.when), b.until && `até ${b.until.split('-').reverse().join('/')}`].filter(Boolean).join(' · ');
    return `<div class="mt-card md-card" data-id="${esc(b.id)}">
      ${b.photo ? `<img class="md-thumb" src="${esc(b.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="md-thumb md-ph" aria-hidden="true">💊</span>'}
      <div class="mt-body">
        <strong>${esc(b.title)}</strong>
        ${b.pres ? `<small>📦 ${esc(b.pres)}</small>` : ''}
        ${line ? `<small>${line}</small>` : ''}
        ${b.note ? `<p class="mt-note">${esc(b.note).replace(/\n/g, '<br>')}</p>` : ''}
        <div class="mt-abate"><button class="btn" data-act="md-remind">🔔 Criar lembrete</button></div>
      </div>
      <span class="md-side"><button class="mt-edit" data-act="md-edit" aria-label="Editar medicamento" title="Editar">✎</button>${b.link ? `<a class="mt-edit md-link" href="${esc(b.link)}" target="_blank" rel="noopener" aria-label="Ver bula e detalhes no Consulta Remédios" title="Ver bula e detalhes">↗</a>` : ''}<button class="mt-edit md-rxbtn ${b.rx ? 'has' : ''}" data-act="md-rx" aria-label="${b.rx ? 'Ver a foto da receita' : 'Pôr a foto da receita'}" title="${b.rx ? 'Ver a foto da receita' : 'Pôr a foto da receita'}">📄</button></span>
    </div>`;
  }).join('');
  const empty = $('#mdEmpty');
  empty.hidden = all.length > 0;
  empty.textContent = `${mdWho} ainda não tem medicamentos cadastrados. Toque em “+ Novo medicamento”.`;
  const rx = Object.values(rxLoad()).filter((e) => e && e.book).sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  $('#mdRx').innerHTML = `<div class="x-head"><h3 class="md-rx-title">📄 Receitas médicas de ${esc(mdWho)}</h3><button class="btn" data-act="rx-new">+ Enviar receita</button></div>
    <p class="muted small">Guarde aqui a foto da receita. Para cadastrar os medicamentos e a frequência a partir dela, envie a foto ao Claude.</p>
    <div class="md-rx-grid">${rx.map((e) => `<button class="md-rx" data-act="rx-open" data-id="${esc(e.book.id)}"><img src="${esc(e.book.photo)}" alt="${esc(e.book.title)}" loading="lazy"><small>${esc(e.book.title)}</small></button>`).join('')}</div>`;
}
/* Cartão de vacinas (só dos pets) */
const VAC_SUG = ['V8 (óctupla)', 'V10 (déctupla)', 'Antirrábica', 'Gripe canina (tosse dos canis)', 'Giárdia', 'Leishmaniose', 'Leptospirose', 'Vermífugo', 'Antipulgas e carrapatos'];
const vacKey = (p = mdWho) => `moema.lista.v1.vacinas.${p}`;
const vacLoad = (p = mdWho) => loadJSON(vacKey(p), {});
function vacSave(obj) {
  try { localStorage.setItem(vacKey(), JSON.stringify(obj)); return true; }
  catch { toast('Sem espaço neste aparelho para salvar.'); return false; }
}
const vacBr = (d) => (d ? String(d).split('-').reverse().join('/') : '');
const vacIso = (dt) => new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function vacTag(next) {
  if (!next) return '';
  const n = vacDays(next);
  if (n < 0) return `<span class="vac-tag late">Vencida (${-n} ${n === -1 ? 'dia' : 'dias'})</span>`;
  if (n <= 30) return `<span class="vac-tag soon">${n === 0 ? 'Refazer hoje' : `Refazer em ${n} ${n === 1 ? 'dia' : 'dias'}`}</span>`;
  return '<span class="vac-tag ok">Em dia</span>';
}
// Vacinas fundamentais de cães (referência geral: reforço anual). [nome, como reconhecer, nome sugerido ao anotar]
const VAC_CORE = [['Polivalente (V8 ou V10)', /\bv ?8\b|\bv ?10\b|polivalente|octupla|dectupla/, 'V10 (déctupla)'], ['Antirrábica', /anti-?r+abica|raiva/, 'Antirrábica']];
const vacCoreOf = (title) => VAC_CORE.find((c) => c[1].test(xNorm(title)));
const vacGroup = (title) => { const c = vacCoreOf(title); return c ? c[0] : xNorm(title).trim(); };
const vacDays = (iso) => Math.round((new Date(iso + 'T12:00') - new Date(vacIso(new Date()) + 'T12:00')) / 864e5);
// Intervalo recomendado para refazer, em meses (referência geral para cães adultos). [como reconhecer, meses, texto]
const VAC_INTV = [
  [/\bv ?8\b|\bv ?10\b|polivalente|octupla|dectupla/, 12, '1 ano'], [/anti-?r+abica|raiva/, 12, '1 ano'],
  [/gripe|tosse|bordetel|traqueobronquite/, 12, '1 ano'], [/giardia/, 12, '1 ano'], [/leish/, 12, '1 ano'], [/lepto/, 12, '1 ano'],
  [/vermifug|verme/, 6, '6 meses'],
];
const vacIntv = (title) => VAC_INTV.find((r) => r[0].test(xNorm(title || '')));
// Data recomendada para refazer, contada da aplicação ('' quando o item não tem intervalo conhecido)
function vacRec(title, date) {
  const r = vacIntv(title); if (!r || !date) return '';
  const dt = new Date(date + 'T12:00'), day = dt.getDate();
  dt.setMonth(dt.getMonth() + r[1]); if (dt.getDate() !== day) dt.setDate(0);
  return vacIso(dt);
}
// Quando vence: a data anotada ou, sem ela, a recomendada pelo intervalo
const vacDue = (b) => b.next || vacRec(b.title, b.date);
// Mostra no formulário a data recomendada, que vale quando "Refazer em" fica em branco
function vacHint() {
  const el = $('#vcHint'); if (!el) return;
  const title = $('#vcF-title').value, r = vacIntv(title), rec = vacRec(title, $('#vcF-date').value);
  el.textContent = rec ? `Recomendado: refazer em ${vacBr(rec)} (${r[2]} depois). Em branco, vale essa data.` : r ? '' : 'Sem intervalo padrão para este item: preencha a data, se houver.';
  $('#vcF-next').placeholder = rec ? vacBr(rec) : '';
}
document.addEventListener('input', (ev) => { if (ev.target.id === 'vcF-title' || ev.target.id === 'vcF-date') vacHint(); });
// A aplicação mais recente de cada vacina (as antigas já tiveram o reforço feito)
function vacLatest(p = mdWho) {
  const m = new Map();
  Object.values(vacLoad(p)).filter((e) => e && e.book).forEach((e) => {
    const g = vacGroup(e.book.title), o = m.get(g);
    if (!o || String(e.book.date || '') > String(o.book.date || '') || (e.book.date === o.book.date && (e.addedAt || 0) > (o.addedAt || 0))) m.set(g, e);
  });
  return m;
}
// Vacinas vencidas ou que vencem em até 30 dias, de todos os pets
function vacAlerts() {
  const out = [];
  Object.keys(MD_PETS).forEach((p) => vacLatest(p).forEach((e, g) => {
    const due = vacDue(e.book); if (!due) return;
    const n = vacDays(due);
    if (n <= 30) out.push({ p, title: vacCoreOf(e.book.title) ? g : e.book.title, n, due });
  }));
  return out.sort((a, b) => a.n - b.n);
}
function vacBanner() {
  const home = $('#home .home-in'); if (!home) return;
  let box = $('#vacAlert');
  const al = vacAlerts();
  if (!al.length) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'vacAlert'; box.className = 'vac-alert'; $('.home-sub').after(box); }
  box.innerHTML = al.map((a) => `<button class="vac-alert-row ${a.n < 0 ? 'late' : 'soon'}" data-act="vac-go" data-p="${esc(a.p)}">💉 <span><strong>${esc(a.p)}: ${esc(a.title)}</strong> ${a.n < 0 ? `está vencida desde ${vacBr(a.due)}` : a.n === 0 ? 'vence hoje' : `vence em ${a.n} ${a.n === 1 ? 'dia' : 'dias'} (${vacBr(a.due)})`}</span></button>`).join('');
}
// Botão com cara de cartão de vacina, no alto da tela dos pets: abre o cartão
function vacBtnPaint() {
  const head = $('#view-medicamentos .x-head'); let b = $('#vacBtn');
  if (!MD_PETS[mdWho]) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'vacBtn'; b.className = 'vac-btn'; b.dataset.act = 'vac-open'; head.appendChild(b); }
  const al = vacAlerts().filter((a) => a.p === mdWho), late = al.filter((a) => a.n < 0).length, latest = vacLatest();
  const miss = VAC_CORE.filter((c) => !latest.get(c[0])).length;
  const st = late ? ['late', `⚠ ${late} ${late === 1 ? 'vencida' : 'vencidas'}`] : miss ? ['none', `${miss} a anotar`] : al.length ? ['soon', 'Vence em breve'] : ['ok', '✓ Em dia'];
  b.title = `Abrir vacinas e vermífugos de ${mdWho}`;
  b.setAttribute('aria-label', `Vacinas e vermífugos de ${mdWho}: ${st[1].replace(/[⚠✓] /, '')}`);
  b.innerHTML = `<svg class="vac-btn-svg" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 50H18a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v36a4 4 0 0 1-4 4h-2"/><path d="M18.5 9.5v34"/>
      <path d="M23 14h21M23 20h21M23 26h21M23 32h13"/>
      <circle class="vac-btn-fill" cx="43" cy="35" r="6.5"/><path d="M40 35l2.2 2.2 4-4.4"/>
      <rect class="vac-btn-fill" x="21" y="45" width="23" height="10" rx="1.5"/><path d="M27 45v4M32 45v4M37 45v4"/>
      <path d="M21 50h-8M13 44.5v11M44 47.5h3v5h-3M47 50h11"/>
    </svg><span class="vac-btn-cap">Vacinas e vermífugos</span><em class="vac-btn-st ${st[0]}">${st[1]}</em>`;
}
// Rosto do pet no alto do cartão: a foto guardada ou, sem foto, o símbolo
const vacFace = () => { const src = localStorage.getItem('moema.foto.' + mdWho) || ''; return src.startsWith('data:image/') ? `<img class="vac-face" src="${esc(src)}" alt="Foto de ${esc(mdWho)}">` : `<span class="vac-face vac-face-ph" aria-hidden="true">${MD_PETS[mdWho] || '🐾'}</span>`; };
function vacView() {
  if (!MD_PETS[mdWho]) return;
  const d = $('#xdlg');
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box vac-dlg"><button class="close" data-act="close" aria-label="Fechar">✕</button>${vacHtml()}</div>`;
  if (!d.open) openDlg(d);
}
function vacHtml() {
  if (!MD_PETS[mdWho]) return '';
  const latest = vacLatest();
  const core = VAC_CORE.map(([name, , sug]) => {
    const e = latest.get(name), due = e ? vacDue(e.book) : '';
    return `<div class="vac-core-row"><span class="vac-core-name"><strong>${esc(name)}</strong><small>${e ? `Última: ${esc(vacBr(e.book.date))} · refazer em ${esc(vacBr(due))}` : 'Nenhuma aplicação anotada'}</small></span>${e ? vacTag(due) : '<span class="vac-tag none">Falta anotar</span>'}<button class="btn" data-act="vac-new" data-t="${esc(sug)}">+ Anotar</button></div>`;
  }).join('');
  const all = Object.values(vacLoad()).filter((e) => e && e.book).sort((a, b) => String(b.book.date || '').localeCompare(String(a.book.date || '')) || (b.addedAt || 0) - (a.addedAt || 0));
  const row = (e) => {
    const b = e.book, due = vacDue(b), nx = due.replace(/-/g, '');
    const end = due ? vacIso(new Date(new Date(due + 'T12:00').getTime() + 864e5)).replace(/-/g, '') : '';
    const cal = due ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`💉 Refazer: ${b.title} (${mdWho})`)}&details=${encodeURIComponent([b.vet, b.note].filter(Boolean).join('\n'))}&dates=${nx}/${end}` : '';
    return `<div class="mt-card vac-row" data-id="${esc(b.id)}">
      <span class="md-thumb md-ph" aria-hidden="true">💉</span>
      <div class="mt-body">
        <strong>${esc(b.title)}</strong>
        <small>📅 Aplicada em ${esc(vacBr(b.date)) || '—'}</small>
        ${due ? `<small class="vac-due">🔁 Refazer em <strong>${esc(vacBr(due))}</strong>${b.next ? '' : ` <span class="muted">(recomendado: ${vacIntv(b.title)[2]})</span>`}</small>` : ''}
        ${(latest.get(vacGroup(b.title)) || e).book.id === b.id ? vacTag(vacDue(b)) : '<span class="vac-tag done">Já refeita</span>'}
        ${b.vet || b.lot ? `<small>${[b.vet && `🩺 ${esc(b.vet)}`, b.lot && `Lote: ${esc(b.lot)}`].filter(Boolean).join(' · ')}</small>` : ''}
        ${b.note ? `<p class="mt-note">${esc(b.note).replace(/\n/g, '<br>')}</p>` : ''}
      </div>
      <span class="md-side"><button class="mt-edit" data-act="vac-edit" aria-label="Editar vacina" title="Editar">✎</button>${cal ? `<a class="mt-edit md-link" href="${esc(cal)}" target="_blank" rel="noopener" aria-label="Pôr a data de refazer na agenda" title="Pôr a data de refazer na agenda">🔔</a>` : ''}</span>
    </div>`;
  };
  return `<div class="vac-box"><div class="x-head"><span class="vac-who">${vacFace()}<h3 class="md-rx-title">Vacinas e vermífugos<small>de ${esc(mdWho)}</small></h3></span><button class="btn" data-act="vac-new">+ Anotar</button></div>
    <div class="vac-core"><p class="vac-core-title">Vacinas fundamentais</p>${core}<p class="muted small">Referência geral para cães adultos: vacinas uma vez por ano; vermífugo a cada 6 meses (ou a cada 3, para quem passeia muito). Filhotes tomam a polivalente em três doses. Confirme o calendário com o veterinário.</p></div>
    ${all.length ? `<div class="mt-list">${all.map(row).join('')}</div>` : `<p class="muted small">Nada anotado ainda. Toque em “+ Anotar” para registrar uma vacina ou um vermífugo.</p>`}</div>`;
}
function vacForm(id, sug) {
  const e = id ? vacLoad()[id] : null, b = e ? e.book : { title: sug || '' };
  const d = $('#xdlg');
  d.dataset.editing = '1';
  d.innerHTML = `<div class="x-box" data-id="${esc(id || '')}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>${id ? 'Editar' : 'Anotar'} vacina ou vermífugo · ${esc(mdWho)}</h2>
    <label class="field">Vacina ou vermífugo<input id="vcF-title" type="text" maxlength="100" value="${esc(b.title || '')}" placeholder="Ex.: V10, Antirrábica, Vermífugo" list="vcSug" autocomplete="off"></label>
    <datalist id="vcSug">${VAC_SUG.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <div class="x-cols">
      <label class="field">Data da aplicação<input id="vcF-date" type="date" value="${esc(b.date || (id ? '' : vacIso(new Date())))}"></label>
      <label class="field">Refazer em <small>opcional</small><input id="vcF-next" type="date" value="${esc(b.next || '')}"></label>
    </div>
    <p id="vcHint" class="muted small vac-hint"></p>
    <div class="vac-plus"><span class="muted small">Ou refazer em:</span><button class="btn" data-act="vac-plus" data-d="21">21 dias</button><button class="btn" data-act="vac-plus" data-d="30">30 dias</button><button class="btn" data-act="vac-plus" data-d="90">3 meses</button><button class="btn" data-act="vac-plus" data-d="180">6 meses</button><button class="btn" data-act="vac-plus" data-d="365">1 ano</button></div>
    <label class="field">Veterinário ou clínica <small>opcional</small><input id="vcF-vet" type="text" maxlength="100" value="${esc(b.vet || '')}"></label>
    <label class="field">Lote ou fabricante <small>opcional</small><input id="vcF-lot" type="text" maxlength="80" value="${esc(b.lot || '')}" placeholder="Como está na etiqueta do cartão"></label>
    <label class="field">Observações <small>opcional</small><textarea id="vcF-note" rows="2" maxlength="500">${esc(b.note || '')}</textarea></label>
    <div class="pick-actions">${id ? '<button class="btn" data-act="vac-del">🗑 Excluir</button>' : ''}<button class="btn" data-act="vac-open">Voltar</button><button class="btn primary" data-act="vac-save">Salvar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
  vacHint();
}
function vacPlus(days) {
  const base = $('#vcF-date').value;
  if (!base) { toast('Preencha primeiro a data da aplicação.'); return; }
  const dt = new Date(base + 'T12:00');
  if (days === 365) dt.setFullYear(dt.getFullYear() + 1); else dt.setDate(dt.getDate() + days);
  $('#vcF-next').value = vacIso(dt);
}
function vacSaveForm(id) {
  const title = $('#vcF-title').value.trim(), date = $('#vcF-date').value || '', next = $('#vcF-next').value || '';
  if (!title) { toast('Escreva o nome da vacina ou do vermífugo.'); return; }
  if (!date) { toast('Preencha a data da aplicação.'); return; }
  if (next && next < date) { toast('A data de refazer não pode ser antes da aplicação.'); return; }
  const all = vacLoad(), now = Date.now(), nid = id || xId('vc'), old = all[nid] || { addedAt: now };
  all[nid] = { ...old, updatedAt: now, book: { id: nid, kind: 'vac', title, date, next, vet: $('#vcF-vet').value.trim(), lot: $('#vcF-lot').value.trim(), note: $('#vcF-note').value.trim() } };
  if (!vacSave(all)) return;
  renderMeds(); vacBanner(); vacView();
  toast('Vacina salva');
}
/* Horários e lembretes */
const MD_REPS = { dia: ['Todo dia', 'FREQ=DAILY'], alt: ['Dia sim, dia não', 'FREQ=DAILY;INTERVAL=2'], sem: ['Uma vez por semana', 'FREQ=WEEKLY'], mes: ['Uma vez por mês', 'FREQ=MONTHLY'] };
const mdTimes = (t) => [...new Set((String(t || '').match(/\b([01]?\d|2[0-3])\s*(?:[:h]\s*([0-5]\d))?\s*h?\b/gi) || []).map((x) => {
  const m = x.match(/(\d{1,2})\s*(?:[:h]\s*(\d{2}))?/); return m ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : '';
}).filter(Boolean))].sort();
function mdRemindData(b) {
  const p2 = (n) => String(n).padStart(2, '0'), now = new Date();
  const text = `💊 ${b.title}${b.dose ? ' – ' + b.dose : ''} (${mdWho})`;
  const details = [b.pres, b.when, b.note].filter(Boolean).join('\n');
  const rule = (MD_REPS[b.rep] || MD_REPS.dia)[1] + (b.until ? `;UNTIL=${b.until.replace(/-/g, '')}T235959Z` : '');
  return mdTimes(b.times).map((t) => {
    const [h, m] = t.split(':').map(Number), s = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (s < now) s.setDate(s.getDate() + 1);
    const e = new Date(s.getTime() + 10 * 60000), f = (d) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`;
    return { t, text, details, rule, start: f(s), end: f(e) };
  });
}
function mdRemind(id) {
  const e = mdLoad()[id];
  if (!e) return;
  const b = e.book, ev = mdRemindData(b), d = $('#xdlg');
  if (!ev.length) { toast('Preencha os horários do medicamento primeiro.'); medForm(id); return; }
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Listas de Moca//Medicamentos//PT', ...ev.flatMap((x, i) => ['BEGIN:VEVENT', `UID:${b.id}-${i}-${Date.now()}@listas-de-moca`, `DTSTAMP:${x.start}`, `DTSTART:${x.start}`, `DTEND:${x.end}`, `RRULE:${x.rule}`,
    `SUMMARY:${x.text.replace(/[,;]/g, ' ')}`, `DESCRIPTION:${x.details.replace(/\n/g, '\\n').replace(/[,;]/g, ' ')}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Hora do medicamento', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>🔔 Lembrete: ${esc(b.title)}</h2>
    <p class="muted">${esc((MD_REPS[b.rep] || MD_REPS.dia)[0])}, às ${ev.map((x) => x.t).join(' e ')}${b.until ? `, até ${b.until.split('-').reverse().join('/')}` : ''}. O lembrete fica na agenda do telefone, que avisa na hora.</p>
    <div class="md-cands">${ev.map((x) => `<a class="btn primary" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(x.text)}&details=${encodeURIComponent(x.details)}&dates=${x.start}/${x.end}&recur=${encodeURIComponent('RRULE:' + x.rule)}">Pôr no Google Agenda: ${x.t}</a>`).join('')}
      <a class="btn" download="lembrete-${esc(xNorm(b.title).replace(/[^a-z0-9]+/g, '-'))}.ics" href="data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}">Outra agenda (arquivo .ics com todos os horários)</a></div>
    <p class="muted small">No Google Agenda, confira o aviso do evento antes de salvar. Um horário abre um lembrete; com mais de um horário, toque em cada botão.</p>
    <div class="pick-actions"><button class="btn" data-act="close">Fechar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}
/* Fotos de receitas médicas (por pessoa) */
const rxKey = (p = mdWho) => `moema.lista.v1.medreceitas.${p}`;
const rxLoad = (p = mdWho) => loadJSON(rxKey(p), {});
function rxSave(obj) {
  try { localStorage.setItem(rxKey(), JSON.stringify(obj)); return true; }
  catch { toast('Sem espaço neste aparelho para guardar a foto. Apague uma receita antiga.'); return false; }
}
function rxAdd(file) {
  if (!file) return;
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    const all = rxLoad(), now = Date.now(), id = xId('rx');
    all[id] = { addedAt: now, updatedAt: now, book: { id, kind: 'rx', title: `Receita de ${new Date(now).toLocaleDateString('pt-BR')}`, photo: c.toDataURL('image/jpeg', 0.7) } };
    if (rxSave(all)) { renderMeds(); toast('Receita guardada'); rxRead(id); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui abrir essa foto.'); };
  img.src = url;
}
// Foto da receita de um medicamento (guardada junto dele)
function mdRxPick(id) {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files[0], img = new Image(), url = f ? URL.createObjectURL(f) : '';
    if (!f) return;
    img.onload = () => {
      const k = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const all = mdLoad();
      if (!all[id]) return;
      all[id].book.rx = c.toDataURL('image/jpeg', 0.7);
      all[id].updatedAt = Date.now();
      if (mdSave(all)) { renderMeds(); mdRxView(id); toast('Foto da receita guardada'); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui abrir essa foto.'); };
    img.src = url;
  };
  photoSource(inp);
}
function mdRxView(id) {
  const e = mdLoad()[id], d = $('#xdlg');
  if (!e) return;
  if (!e.book.rx) { mdRxPick(id); return; }
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>📄 Receita: ${esc(e.book.title)}</h2>
    <img class="md-rx-full" src="${esc(e.book.rx)}" alt="Foto da receita">
    <div class="pick-actions"><button class="btn" data-act="md-rx-del">🗑 Tirar</button><button class="btn" data-act="md-rx-new">Trocar foto</button><button class="btn" data-act="close">Fechar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}
function rxOpen(id) {
  const e = rxLoad()[id], d = $('#xdlg');
  if (!e) return;
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>${esc(e.book.title)} · ${esc(mdWho)}</h2>
    <img class="md-rx-full" src="${esc(e.book.photo)}" alt="Foto da receita">
    <div class="pick-actions"><button class="btn" data-act="rx-del">🗑 Excluir</button><button class="btn primary" data-act="rx-read">🔎 Ler e cadastrar</button><button class="btn" data-act="close">Fechar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}
function medForm(id) {
  const e = id ? mdLoad()[id] : null, b = e ? e.book : {};
  const d = $('#xdlg');
  d.dataset.editing = '1';
  d.innerHTML = `<div class="x-box" data-id="${esc(id || '')}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>${id ? 'Editar medicamento' : 'Novo medicamento'} · ${esc(mdWho)}</h2>
    <label class="field">Nome do medicamento<input id="mdF-title" type="text" maxlength="120" value="${esc(b.title || '')}" placeholder="Ex.: Dorflex, Losartana 50mg"></label>
    <div class="md-find"><button class="btn" data-act="md-find">🔎 Procurar dosagem e foto</button><span id="mdF-status" class="muted small"></span></div>
    <div id="mdF-cands" class="md-cands"></div>
    <div class="md-photo-row"><span id="mdF-prev"></span><span class="md-photo-btns"><button class="btn" data-act="md-photo-find">🔎 Procurar foto</button><button class="btn" data-act="md-photo-own">📷 Usar minha foto</button><button class="btn" id="mdF-photoDel" data-act="md-photo-del" hidden>Remover foto</button></span></div>
    <div id="mdF-pcands" class="bar-cands"></div>
    <input id="mdF-photo" type="hidden" value="${esc(b.photo || '')}"><input id="mdF-link" type="hidden" value="${esc(b.link || '')}">
    <label class="field">Dosagem e apresentação <small>da caixa</small><input id="mdF-pres" type="text" maxlength="140" value="${esc(b.pres || '')}" placeholder="Ex.: 50mg, caixa com 30 comprimidos"></label>
    <label class="field">Quanto tomar <small>conforme a receita</small><input id="mdF-dose" type="text" maxlength="80" value="${esc(b.dose || '')}" placeholder="Ex.: 1 comprimido"></label>
    <div class="x-cols">
      <label class="field">Horários <small>para o lembrete</small><input id="mdF-times" type="text" maxlength="60" value="${esc(b.times || '')}" placeholder="Ex.: 08:00, 20:00"></label>
      <label class="field">Frequência<select id="mdF-rep">${Object.keys(MD_REPS).map((k) => `<option value="${k}"${(b.rep || 'dia') === k ? ' selected' : ''}>${MD_REPS[k][0]}</option>`).join('')}</select></label>
      <label class="field">Até quando <small>opcional</small><input id="mdF-until" type="date" value="${esc(b.until || '')}"></label>
    </div>
    <label class="field">Como tomar <small>opcional</small><input id="mdF-when" type="text" maxlength="120" value="${esc(b.when || '')}" placeholder="Ex.: depois do café, em jejum"></label>
    <label class="field">Observações <small>opcional</small><textarea id="mdF-note" rows="3" maxlength="800" placeholder="Para que serve, quem receitou, até quando…">${esc(b.note || '')}</textarea></label>
    <div class="pick-actions">${id ? '<button class="btn" data-act="md-del">🗑 Excluir</button>' : ''}<button class="btn" data-act="close">Cancelar</button><button class="btn primary" data-act="md-save">Salvar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
  mdPaintPhoto();
}
const mdPhotoOk = (u) => (/^data:image\//.test(u || '') ? u : safeUrl(u) || '');
// Fotos de uso livre (Wikimedia Commons), para remédios de receita, que as farmácias não mostram
async function mdPhotoSearch(name) {
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=' + encodeURIComponent(name) + '&prop=imageinfo&iiprop=url|mime&iiurlwidth=330';
  const j = await (await fetch(u)).json();
  return Object.values((j.query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0))
    .filter((p) => p.imageinfo && /^image\/(jpeg|png|webp)$/.test(p.imageinfo[0].mime) && !/synth|structure|formula|molecul|skeletal|ball|3d|chart|graph|stats/i.test(p.title))
    .map((p) => p.imageinfo[0].thumburl || p.imageinfo[0].url).slice(0, 6);
}
async function mdPhotoFindUi() {
  const term = $('#mdF-title').value.trim(), box = $('#mdF-pcands');
  if (term.length < 3) { toast('Escreva o nome do medicamento primeiro.'); return; }
  box.innerHTML = '<small class="muted">Procurando fotos…</small>';
  let list = [];
  try { list = await mdPhotoSearch(term.split(/\s+/)[0]); } catch { list = []; }
  if (!$('#mdF-pcands')) return;
  box.innerHTML = list.length ? '<small class="muted">Fotos de uso livre (podem ser de outro país). Toque na que servir:</small>' + list.map((x) => `<button class="bar-cand" data-act="md-photo-pick" data-u="${esc(x)}"><img src="${esc(x)}" alt=""></button>`).join('')
    : '<small class="muted">Não achei foto livre deste medicamento. Use “📷 Usar minha foto” e fotografe a caixa.</small>';
}
function mdPhotoOwn() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => {
    const f = inp.files[0], img = new Image(), url = f ? URL.createObjectURL(f) : '';
    if (!f) return;
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      if (!$('#mdF-photo')) return;
      $('#mdF-photo').value = c.toDataURL('image/jpeg', 0.75);
      $('#mdF-pcands').innerHTML = '';
      mdPaintPhoto();
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Não consegui abrir essa foto.'); };
    img.src = url;
  };
  photoSource(inp);
}
function mdPaintPhoto() {
  const u = mdPhotoOk($('#mdF-photo').value);
  $('#mdF-prev').innerHTML = u ? `<img class="md-thumb md-big" src="${esc(u)}" alt="Foto do medicamento" referrerpolicy="no-referrer">` : '';
  $('#mdF-photoDel').hidden = !u;
}
// Procura o medicamento no Consulta Remédios (pelo leitor próprio) e devolve nome, dosagem/apresentação, foto e link.
const mdCap = (t) => t.replace(/(^|[\s-])([a-zà-ú])/g, (m, a, c) => a + c.toUpperCase());
async function mdSearch(term) {
  const res = await fetch(RC_PROXIES[0]('https://consultaremedios.com.br/busca?termo=' + encodeURIComponent(term)));
  if (res.status === 502) return []; // o site não achou nada com esse nome
  if (!res.ok) throw new Error('busca ' + res.status);
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html'), seen = new Set(), out = [];
  doc.querySelectorAll('a[href$="/p"] img').forEach((img) => {
    const href = img.closest('a').getAttribute('href') || '', seg = href.split('/').filter(Boolean);
    if (seg.length < 3 || seen.has(href)) return;
    seen.add(href);
    const alt = (img.getAttribute('alt') || '').replace(/\s+/g, ' ').trim(), words = alt.split(' '), n = seg[0].split('-').length;
    const name = mdCap(words.slice(0, n).join(' ').replace(/,$/, '')) || mdCap(seg[0].replace(/-/g, ' '));
    const pres = words.slice(n).join(' ').replace(/^[,\s]+/, '') || seg[1].replace(/-/g, ' ');
    let photo = img.getAttribute('src') || img.getAttribute('data-src') || '';
    if (/\/generic\//i.test(photo) || /\.svg(\?|$)/i.test(photo)) photo = ''; // imagem genérica de tarja: não é a foto da caixa
    out.push({ name, pres, photo: safeUrl(photo) || '', link: 'https://consultaremedios.com.br' + href });
  });
  return out.slice(0, 8);
}
let mdCands = [];
async function mdFindUi() {
  const term = $('#mdF-title').value.trim(), st = $('#mdF-status');
  if (term.length < 3) { toast('Escreva o nome do medicamento primeiro.'); $('#mdF-title').focus(); return; }
  st.textContent = 'Procurando…';
  $('#mdF-cands').innerHTML = '';
  try { mdCands = await mdSearch(term); } catch { mdCands = []; st.textContent = 'Não consegui consultar agora. Preencha à mão ou tente de novo.'; return; }
  if (!$('#mdF-cands')) return; // fechou o quadro enquanto procurava
  st.textContent = mdCands.length ? 'Toque no que você tem em casa:' : 'Nada encontrado com esse nome. Confira a grafia ou preencha à mão.';
  $('#mdF-cands').innerHTML = mdCands.map((c, i) => `<button class="md-cand" data-act="md-pick" data-i="${i}">
    ${c.photo ? `<img class="md-thumb" src="${esc(c.photo)}" alt="" referrerpolicy="no-referrer">` : '<span class="md-thumb md-ph" aria-hidden="true">💊</span>'}
    <span><strong>${esc(c.name)}</strong><small>${esc(c.pres)}</small></span></button>`).join('');
}
function mdPick(i) {
  const c = mdCands[i];
  if (!c) return;
  $('#mdF-title').value = c.name;
  $('#mdF-pres').value = c.pres;
  $('#mdF-photo').value = c.photo;
  $('#mdF-link').value = c.link;
  $('#mdF-cands').innerHTML = '';
  $('#mdF-status').textContent = c.photo ? 'Dosagem e foto preenchidas. Confira com a caixa.' : 'Dosagem preenchida. As farmácias não mostram a caixa de remédio de receita: veja as fotos abaixo ou use a sua.';
  mdPaintPhoto();
  if (!c.photo) mdPhotoFindUi();
}
function medSave(id) {
  const title = $('#mdF-title').value.trim();
  if (!title) { toast('Escreva o nome do medicamento.'); $('#mdF-title').focus(); return; }
  const all = mdLoad(), now = Date.now(), nid = id || xId('md'), old = all[nid] || { addedAt: now };
  all[nid] = { ...old, updatedAt: now, book: { id: nid, kind: 'med', rx: (old.book && old.book.rx) || undefined, title, pres: $('#mdF-pres').value.trim(), photo: mdPhotoOk($('#mdF-photo').value), link: safeUrl($('#mdF-link').value) || '', dose: $('#mdF-dose').value.trim(), when: $('#mdF-when').value.trim(), times: mdTimes($('#mdF-times').value).join(', '), rep: $('#mdF-rep').value, until: $('#mdF-until').value || '', note: $('#mdF-note').value.trim() } };
  if (!mdSave(all)) return;
  renderMeds();
  $('#xdlg').close();
  toast('Medicamento salvo');
}

/* ---------- Leitor de receita (roda no próprio aparelho; a foto não sai dele) ---------- */
const RX_OCR = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let rxOcrLoading = null;
function rxOcrLib() {
  if (window.Tesseract) return Promise.resolve();
  if (!rxOcrLoading) rxOcrLoading = new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = RX_OCR; sc.onload = res;
    sc.onerror = () => { rxOcrLoading = null; rej(new Error('sem leitor')); };
    document.head.appendChild(sc);
  });
  return rxOcrLoading;
}
// Horários sugeridos a partir da frequência escrita na receita
function rxTimes(t) {
  const s = xNorm(t), byN = { 24: '08:00', 12: '08:00, 20:00', 8: '06:00, 14:00, 22:00', 6: '06:00, 12:00, 18:00, 00:00', 4: '06:00, 10:00, 14:00, 18:00, 22:00, 02:00' };
  const byX = { 1: '08:00', 2: '08:00, 20:00', 3: '08:00, 14:00, 20:00', 4: '08:00, 12:00, 16:00, 20:00' }, word = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4 };
  let m = s.match(/(\d{1,2})\s*(?:em|\/)\s*(\d{1,2})\s*(?:h\b|hs\b|horas?)/);
  if (m && m[1] === m[2] && byN[m[1]]) return byN[m[1]];
  m = s.match(/a cada\s*(\d{1,2})\s*(?:h\b|hs\b|horas?)/);
  if (m && byN[m[1]]) return byN[m[1]];
  m = s.match(/(\d|uma?|duas|dois|tres|quatro)\s*(?:x|vez(?:es)?)\s*(?:ao|por|\/|no)?\s*dia/);
  if (m) { const n = word[m[1]] || Number(m[1]); if (byX[n]) return byX[n]; }
  if (/\b(?:1|um|uma)\s*(?:cps?|comprimidos?|capsulas?)?\s*(?:por|ao)\s*dia/.test(s)) return '08:00';
  if (/jejum/.test(s)) return '07:00';
  if (/noite|deitar|dormir/.test(s)) return /manha/.test(s) ? '08:00, 22:00' : '22:00';
  if (/manha|cafe/.test(s)) return '08:00';
  if (/almoco/.test(s)) return '12:00';
  return '';
}
// Separa o texto lido em medicamentos (nome, apresentação, quanto e como tomar)
function rxParse(text) {
  const UNIT = /(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|ug|g|ml|ui|%)(?![a-zà-ú])/i;
  const FORM = /(comprimid|c[aá]psul|gotas|xarope|pomada|creme|ampola|sach[eê]|spray|suspens[aã]o|solu[cç][aã]o|\bcx\b|caixa|frasco|\bcp\b|\bcps\b)/i;
  const INSTR = /(tomar|aplicar|usar\b|pingar|ingerir|inalar|passar\b|\bde\s*\d+\s*em\s*\d+|\d+\s*\/\s*\d+\s*h|\d\s*x\b|vez(?:es)?\s*(?:ao|por)\s*dia|a cada\s*\d+|por\s*\d+\s*dias|se (?:dor|febre|necess))/i;
  const SKIP = /^(dr\.?a?\b|crm|crmv|paciente|nome\b|data\b|endere|tel\b|telefone|cpf|rg\b|rua\b|av\.?\b|cep\b|receitu|assinatura|uso (?:oral|interno|externo|t[oó]pico|cont[ií]nuo)\s*:?$)/i;
  const QTY = /(\d+(?:[.,]\d+)?|uma?|meio|meia|dois|duas|tr[eê]s)\s*(comprimidos?|c[aá]psulas?|gotas?|ml|jatos?|sach[eê]s?|ampolas?|cp|cps|medidas?|aplica[cç][oõ]es|aplica[cç][aã]o)(?![a-zà-ú])/i;
  const NUM = /^\s*\d{1,2}\s*[).]\s*/, GAP = '\u0001';
  const L = String(text || '').split(/\r?\n/).map((l) => l.replace(/[._\-–—]{3,}/g, GAP).replace(/\s+/g, ' ').trim()).filter((l) => l.replace(/\u0001/g, '').length > 2)
    .map((raw) => { const l = raw.replace(NUM, '').replace(/^[-•*]\s*/, ''); return { l, num: NUM.test(raw), iPos: l.search(INSTR), skip: SKIP.test(l.replace(/\u0001/g, ' ')) }; });
  const items = []; let cur = null, open = false;
  L.forEach((x, i) => {
    if (x.skip) { open = false; return; }
    const nx = L[i + 1], hasMed = UNIT.test(x.l) || FORM.test(x.l);
    // É medicamento: tem dosagem/forma, ou está numerado (1), 2)...), ou a linha seguinte começa com "Tomar/Aplicar…"
    if (x.iPos !== 0 && (hasMed || x.num || (nx && nx.iPos === 0 && !nx.skip))) {
      const head = x.iPos > 0 ? x.l.slice(0, x.iPos).trim() : x.l, rest = x.iPos > 0 ? x.l.slice(x.iPos).trim() : '';
      const g = head.indexOf(GAP), first = g >= 0 ? head.slice(0, g) : head, u = first.match(UNIT), f = first.match(FORM);
      const cut = Math.min(u ? u.index : 999, f ? f.index : 999, first.length);
      const name = first.slice(0, cut).replace(/[\s,;:(\-–]+$/, '').trim() || first.trim();
      if (name.length >= 3 && /[a-zà-ú]{3}/i.test(name)) {
        cur = { title: name.slice(0, 120), pres: head.slice(name.length).replace(/\u0001/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, ''), when: rest };
        items.push(cur); open = true;
        return;
      }
    }
    // Só as linhas de instrução logo abaixo do medicamento entram em "como tomar"
    if (cur && open && x.iPos >= 0) cur.when = (cur.when ? cur.when + ' ' : '') + x.l.replace(/\u0001/g, ' ');
    else open = false;
  });
  return items.map((it) => {
    const q = it.when.match(QTY), n = xNorm(it.when);
    return { ...it, when: it.when.slice(0, 300), dose: q ? q[0] : '', times: rxTimes(it.when), rep: /dias alternados|dia sim/.test(n) ? 'alt' : /(?:por|na|a) semana|semanal/.test(n) ? 'sem' : /(?:por|ao) mes|mensal/.test(n) ? 'mes' : 'dia' };
  });
}
// Amplia a foto e tira a cor antes de ler: melhora a leitura de letra pequena
function rxPrep(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      try {
        const k = Math.max(1, Math.min(2, 3000 / Math.max(img.width, img.height))), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        if ('filter' in x) x.filter = 'grayscale(1) contrast(1.4)';
        x.drawImage(img, 0, 0, c.width, c.height);
        res(c);
      } catch { res(src); }
    };
    img.onerror = () => res(src);
    img.src = src;
  });
}
let rxReadRun = 0;
async function rxRead(id) {
  const e = rxLoad()[id], d = $('#xdlg'), run = ++rxReadRun;
  if (!e) return;
  delete d.dataset.editing;
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>🔎 Lendo a receita…</h2>
    <p id="rxR-status" class="muted">Preparando o leitor. Na primeira vez ele é baixado e pode demorar um pouco.</p>
    <progress id="rxR-bar" class="rx-bar" max="1" value="0"></progress>
    <p class="muted small">A leitura é feita neste aparelho; a foto não é enviada para lugar nenhum.</p>
  </div>`;
  if (!d.open) openDlg(d);
  let text = '';
  try {
    await rxOcrLib();
    const r = await window.Tesseract.recognize(await rxPrep(e.book.photo), 'por', { logger: (m) => {
      if (run !== rxReadRun || !$('#rxR-bar')) return;
      if (m.status === 'recognizing text') { $('#rxR-status').textContent = `Lendo o texto… ${Math.round(m.progress * 100)}%`; $('#rxR-bar').value = m.progress; }
      else $('#rxR-status').textContent = 'Preparando o leitor…';
    } });
    text = (r && r.data && r.data.text) || '';
  } catch (err) {
    if (run === rxReadRun && d.open && $('#rxR-status')) { $('#rxR-status').textContent = 'Não consegui abrir o leitor. Confira a internet (ele é baixado na primeira vez) e tente de novo.'; $('#rxR-bar').hidden = true; }
    return;
  }
  if (run !== rxReadRun || !d.open || !$('#rxR-status')) return; // a pessoa fechou ou abriu outra coisa
  rxReview(id, rxParse(text), text);
}
function rxReview(id, items, text) {
  const d = $('#xdlg');
  const row = (it, i) => `<fieldset class="rx-item" data-i="${i}">
      <label class="rx-on"><input type="checkbox" class="rxI-on" checked> Cadastrar este</label>
      <label class="field">Nome<input class="rxI-title" type="text" maxlength="120" value="${esc(it.title)}"></label>
      <label class="field">Apresentação<input class="rxI-pres" type="text" maxlength="120" value="${esc(it.pres)}"></label>
      <div class="x-cols"><label class="field">Quanto tomar<input class="rxI-dose" type="text" maxlength="60" value="${esc(it.dose)}"></label>
      <label class="field">Horários<input class="rxI-times" type="text" maxlength="80" value="${esc(it.times)}" placeholder="08:00, 20:00"></label></div>
      <label class="field">Frequência<select class="rxI-rep">${Object.keys(MD_REPS).map((k) => `<option value="${k}"${it.rep === k ? ' selected' : ''}>${esc(MD_REPS[k][0])}</option>`).join('')}</select></label>
      <label class="field">Como tomar (texto lido)<textarea class="rxI-when" rows="2" maxlength="300">${esc(it.when)}</textarea></label>
    </fieldset>`;
  d.dataset.editing = '1';
  d.innerHTML = `<div class="x-box" data-id="${esc(id)}">
    <button class="close" data-act="close" aria-label="Fechar">✕</button>
    <h2>Conferir a leitura · ${esc(mdWho)}</h2>
    ${items.length ? `<p class="rx-warn">⚠️ O leitor erra, principalmente em letra de mão. Compare cada campo com a receita e corrija antes de salvar. Os horários são só uma sugestão.</p>${items.map(row).join('')}`
    : `<p class="rx-warn">Não consegui reconhecer medicamentos nesta foto. Isso é comum em receita escrita à mão ou foto escura/torta. Tente uma foto mais nítida, cadastre à mão ou envie a foto ao Claude.</p>`}
    <details class="rx-raw"><summary>Ver o texto que o leitor enxergou</summary><pre>${esc(text.trim() || '(nada)')}</pre></details>
    <div class="pick-actions">${items.length ? `<button class="btn primary" data-act="rx-read-save">Salvar os marcados</button>` : `<button class="btn primary" data-act="md-new">Cadastrar à mão</button>`}<button class="btn" data-act="close">Cancelar</button></div>
  </div>`;
  if (!d.open) openDlg(d);
}
function rxReviewSave() {
  const all = mdLoad(), now = Date.now(), day = new Date(now).toLocaleDateString('pt-BR');
  let n = 0;
  for (const f of $$('#xdlg .rx-item')) {
    const v = (c) => f.querySelector(c).value.trim(), title = v('.rxI-title');
    if (!f.querySelector('.rxI-on').checked || !title) continue;
    const nid = xId('md');
    all[nid] = { addedAt: now + n, updatedAt: now + n, book: { id: nid, kind: 'med', title, pres: v('.rxI-pres'), photo: '', link: '', dose: v('.rxI-dose'), when: v('.rxI-when'), times: mdTimes(v('.rxI-times')).join(', '), rep: v('.rxI-rep'), until: '', note: `Cadastrado pela leitura da receita de ${day}.` } };
    n++;
  }
  if (!n) { toast('Marque pelo menos um medicamento com nome.'); return; }
  if (!mdSave(all)) return;
  delete $('#xdlg').dataset.editing;
  $('#xdlg').close();
  renderMeds();
  toast(n === 1 ? '1 medicamento cadastrado' : `${n} medicamentos cadastrados`);
}

/* ---------- Eventos ---------- */document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const holder = el.closest('[data-id]'), id = holder ? holder.dataset.id : '';
  switch (el.dataset.act) {
    case 'area': openArea(el.dataset.a); break;
    case 'about': openAbout(); break;
    case 'rc-new': recipeForm(''); break;
    case 'rc-open': recipeView(id); break;
    case 'rc-edit': recipeForm(id); break;
    case 'rc-cancel': rcDraft = null; recipeView(id); break;
    case 'rc-save': recipeSave(); break;
    case 'rc-photo': photoSource($('#rcPhotoInput')); break;
    case 'rc-import': recipeImport(); break;
    case 'rc-photo-del': if (rcDraft) { rcDraft.photo = ''; paintDraftPhoto(); } break;
    case 'rc-del': {
      const all = xLoad(RC.store), orig = RC.store === 'drinks' && DRINKS_MAP[id];
      if (!all[id] || !confirm(orig ? 'Desfazer as suas mudanças e voltar ao drink original?' : `${RC.delQ} “${all[id].book.title}”?`)) break;
      delete all[id];
      xSave(RC.store, all);
      $('#xdlg').close();
      renderRecipes();
      toast(orig ? 'Drink original de volta' : RC.gone);
      break;
    }
    case 'bar-open': rcDraft = null; barView(); break;
    case 'bar-add': barAdd(); break;
    case 'bar-add-photo': barAddPhoto(); break;
    case 'bar-edit': barForm(id); break;
    case 'bar-save': barSave(id); break;
    case 'bar-find': barFindUi(); break;
    case 'bar-pick': if (rcDraft) { rcDraft.photo = el.dataset.u; paintDraftPhoto(); } break;
    case 'bar-toggle': if (barChange(id, (e) => { e.have = e.have === false; })) barRefresh(); break;
    case 'bar-out': toast('Segure o botão Acabou por 2 segundos.'); break;
    case 'bar-filter': rcBarMode = 'ok'; $('#xdlg').close(); renderRecipes(); break;
    case 'bar-del': {
      const cur = xLoad('bar')[id];
      if (!cur || !confirm(`Excluir a garrafa “${cur.book.title}” do bar?`)) break;
      barChange(id, (e, all) => { delete all[id]; });
      rcDraft = null;
      renderRecipes(); barView();
      toast('Garrafa excluída');
      break;
    }
    case 'md-who': mdWho = el.dataset.p; try { localStorage.setItem(MD_WHO_KEY, mdWho); } catch { /* só não lembra */ } renderMeds(); break;
    case 'md-remind': mdRemind(id); break;
    case 'md-rx': mdRxView(id); break;
    case 'md-rx-new': mdRxPick(id); break;
    case 'md-rx-del': {
      const all = mdLoad();
      if (!all[id] || !confirm('Tirar a foto da receita deste medicamento?')) break;
      delete all[id].book.rx;
      all[id].updatedAt = Date.now();
      mdSave(all);
      $('#xdlg').close();
      renderMeds();
      toast('Foto da receita tirada');
      break;
    }
    case 'rx-new': { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = () => rxAdd(inp.files[0]); photoSource(inp); break; }
    case 'rx-open': rxOpen(id); break;
    case 'rx-read': rxRead(id); break;
    case 'rx-read-save': rxReviewSave(); break;
    case 'rx-del': {
      const all = rxLoad();
      if (!all[id] || !confirm('Excluir esta foto de receita?')) break;
      delete all[id];
      rxSave(all);
      $('#xdlg').close();
      renderMeds();
      toast('Receita excluída');
      break;
    }
    case 'vac-new': vacForm('', el.dataset.t); break;
    case 'vac-go': mdWho = el.dataset.p; try { localStorage.setItem(MD_WHO_KEY, mdWho); } catch { /* só não lembra */ } openArea('medicamentos'); setTimeout(vacView, 550); break;
    case 'vac-open': vacView(); break;
    case 'vac-edit': vacForm(id); break;
    case 'vac-plus': vacPlus(Number(el.dataset.d)); break;
    case 'vac-save': vacSaveForm(id); break;
    case 'vac-del': {
      const all = vacLoad();
      if (!all[id] || !confirm(`Excluir a vacina “${all[id].book.title}” do cartão?`)) break;
      delete all[id];
      vacSave(all);
      renderMeds(); vacBanner(); vacView();
      toast('Vacina excluída');
      break;
    }
    case 'md-new': medForm(''); break;
    case 'md-find': mdFindUi(); break;
    case 'md-pick': mdPick(Number(el.dataset.i)); break;
    case 'md-photo-del': $('#mdF-photo').value = ''; mdPaintPhoto(); break;
    case 'md-photo-find': mdPhotoFindUi(); break;
    case 'md-photo-own': mdPhotoOwn(); break;
    case 'md-photo-pick': $('#mdF-photo').value = el.dataset.u; $('#mdF-pcands').innerHTML = ''; mdPaintPhoto(); break;
    case 'md-edit': medForm(id); break;
    case 'md-save': medSave(id); break;
    case 'md-del': {
      const all = mdLoad();
      if (!all[id] || !confirm(`Excluir o medicamento “${all[id].book.title}”?`)) break;
      delete all[id];
      mdSave(all);
      $('#xdlg').close();
      renderMeds();
      toast('Medicamento excluído');
      break;
    }
    case 'mt-new': goalForm(''); break;
    case 'mt-fold': mtFoldToggle(el.dataset.cat || ''); break;
    case 'mt-edit': goalForm(id); break;
    case 'mt-save': goalSave(id); break;
    case 'mt-abate': goalAbate(id, el.parentElement.querySelector('.mt-q').value); break;
    case 'mt-log': goalLog(id); break;
    case 'mt-abate-log': if (goalAbate(id, $('#mtL-q').value, $('#mtL-day').value)) goalLog(id); break;
    case 'mt-log-del': if (confirm('Apagar este lançamento?')) { goalLogDel(id, el.dataset.at, el.dataset.q); goalLog(id); } break;
    case 'mt-done': goalChange(id, (e) => { e.done = !e.done; if (e.done) { e.doneAt = Date.now(); toast('🎉 Meta concluída!'); } else delete e.doneAt; }); break;
    case 'mt-del': {
      const all = xLoad('metas');
      if (!all[id] || !confirm(`Excluir a meta “${all[id].book.title}”?`)) break;
      delete all[id];
      xSave('metas', all);
      $('#xdlg').close();
      renderGoalsX();
      toast('Meta excluída');
      break;
    }
    default:
  }
});
$('#rcSearch').addEventListener('input', renderRecipes);
$('#rcCat').addEventListener('change', renderRecipes);
$('#rcTagSel').addEventListener('change', (ev) => { rcTagFilter = ev.target.value; renderRecipes(); });
$('#rcTags').addEventListener('click', (ev) => {
  const bar = ev.target.closest('[data-bar]');
  if (bar) { rcBarMode = rcBarMode === bar.dataset.bar ? '' : bar.dataset.bar; renderRecipes(); return; }
  const c = ev.target.closest('[data-tag]'); if (!c) return; rcTagFilter = c.dataset.tag; renderRecipes();
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'barF-name') { ev.preventDefault(); barAdd(); } });
$('#rcPhotoInput').addEventListener('change', (ev) => { const f = ev.target.files[0]; ev.target.value = ''; recipePhoto(f); });
// Com o formulário aberto, tocar fora da janela não fecha (para não perder o que foi digitado)
$('#xdlg').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget && ev.currentTarget.dataset.editing) ev.stopImmediatePropagation(); }, true);
$('#xdlg').addEventListener('close', () => { rcDraft = null; delete $('#xdlg').dataset.editing; });

// Trocar de pessoa ou receber dados de outro aparelho: redesenha a área aberta
{
  const sp = switchProfile;
  switchProfile = function (p) { sp(p); if (area) { $('#brandSub').textContent = `${AREAS[area].icon} ${AREAS[area].name}`; renderArea(); } }; // eslint-disable-line no-global-assign
  const sr = window.moemaSyncRefresh;
  window.moemaSyncRefresh = (keys, extras) => { sr(keys, extras); if (area && keys.some((k) => k === xKey(area))) renderArea(); if (area === 'medicamentos' && keys.some((k) => (k.startsWith('moema.lista.v1.medicamentos.') || k.startsWith('moema.lista.v1.medreceitas.') || k.startsWith('moema.lista.v1.vacinas.')))) renderMeds(); if (keys.some((k) => k.startsWith('moema.lista.v1.vacinas.'))) vacBanner(); if (area === 'drinks' && keys.some((k) => k === xKey('bar'))) barRefresh(); if ((area === 'drinks' || area === 'receitas') && keys.some((k) => k === xKey(rcFavStore()))) renderRecipes(); };
}
// Aviso de vacina vencida na abertura
{ const sh = showHome; showHome = function () { sh(); vacBanner(); }; } // eslint-disable-line no-global-assign
vacBanner();
// Recarregou dentro de uma área: volta para ela
if (pendingArea) { const a = pendingArea; pendingArea = ''; openArea(a, true); }

document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || !ev.target.classList || !ev.target.classList.contains('mt-q')) return;
  ev.preventDefault();
  const b = ev.target.parentElement.querySelector('[data-act^="mt-abate"]');
  if (b) b.click();
});
// Segurar um cartão de receita ou drink por 3 segundos: favorita ou tira dos favoritos
let rcHold = null, rcHoldUntil = 0;
function rcHoldCancel() { if (rcHold) { clearTimeout(rcHold.t); rcHold.card.classList.remove('holding'); rcHold = null; } }
document.addEventListener('pointerdown', (ev) => {
  const card = ev.target.closest && ev.target.closest('#rcGrid .rc-card');
  if (!card || (ev.button && ev.button !== 0)) return;
  rcHoldCancel();
  card.classList.add('holding');
  rcHold = { card, x: ev.clientX, y: ev.clientY, t: setTimeout(() => {
    const id = card.dataset.id;
    rcHold = null;
    rcHoldUntil = Date.now() + 900;
    if (navigator.vibrate) navigator.vibrate(40);
    rcFavToggle(id);
  }, 3000) };
});
document.addEventListener('pointermove', (ev) => { if (rcHold && Math.hypot(ev.clientX - rcHold.x, ev.clientY - rcHold.y) > 14) rcHoldCancel(); });
['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, rcHoldCancel));
document.addEventListener('click', (ev) => { if (Date.now() < rcHoldUntil) { ev.stopPropagation(); ev.preventDefault(); } }, true);
document.addEventListener('contextmenu', (ev) => { if (ev.target.closest && ev.target.closest('#rcGrid .rc-card, .bar-out')) ev.preventDefault(); });
// Bar: "Acabou" só vale segurando 2 segundos (evita marcar sem querer)
let barHold = null;
function barHoldCancel() { if (barHold) { clearTimeout(barHold.t); barHold.btn.classList.remove('holding'); barHold = null; } }
document.addEventListener('pointerdown', (ev) => {
  const btn = ev.target.closest && ev.target.closest('.bar-out');
  if (!btn || (ev.button && ev.button !== 0)) return;
  const row = btn.closest('[data-id]'), id = row ? row.dataset.id : '';
  if (!id) return;
  barHoldCancel();
  btn.classList.add('holding');
  barHold = { btn, x: ev.clientX, y: ev.clientY, t: setTimeout(() => {
    barHold = null;
    rcHoldUntil = Date.now() + 900; // o toque que sobra ao soltar não conta
    if (navigator.vibrate) navigator.vibrate(40);
    if (barChange(id, (e) => { e.have = false; })) { barRefresh(); toast('Marcado como acabou'); }
  }, 2000) };
});
document.addEventListener('pointermove', (ev) => { if (barHold && Math.hypot(ev.clientX - barHold.x, ev.clientY - barHold.y) > 14) barHoldCancel(); });
['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, barHoldCancel));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.id === 'mdF-title') { ev.preventDefault(); mdFindUi(); } });
/* ---------- Cada pessoa só altera as próprias listas (pode ver as três) ----------
   Vale para quem entrou com a conta Google. Listas dos pets e o bar/drinks são da família e seguem liberados. */
const roMe = () => (window.moemaSync && moemaSync.enabled() && PROFILES.includes(moemaSync.person()) ? moemaSync.person() : '');
const roProfile = () => { const me = roMe(); return !!me && profile !== me; };
const roMed = () => { const me = roMe(); return !!me && PROFILES.includes(mdWho) && mdWho !== me; };
const RO_P_ACTS = new Set(['month-edit', 'month-save', 'want', 'status', 'remove', 'fmt', 'rate', 'pick-start', 'import-list', 'import-run', 'mt-new', 'mt-edit', 'mt-save', 'mt-del', 'mt-done', 'mt-abate', 'mt-abate-log', 'mt-log', 'mt-log-del']);
const RO_RC_ACTS = new Set(['rc-new', 'rc-edit', 'rc-del', 'rc-import', 'rc-photo', 'rc-photo-del', 'rc-save']);
const RO_M_ACTS = new Set(['md-new', 'md-edit', 'md-del', 'md-save', 'md-pick', 'md-photo-del', 'md-photo-find', 'md-photo-own', 'md-photo-pick', 'md-rx-new', 'md-rx-del', 'rx-new', 'rx-del', 'rx-read', 'rx-read-save', 'vac-new', 'vac-edit', 'vac-del', 'vac-plus', 'vac-save']);
const RO_RC_OPEN = new Set(['rc-import', 'rc-photo', 'rc-photo-del', 'rc-save']);
let roLastTouch = 0, roLastToast = 0;
function roSay(owner) {
  if (Date.now() - roLastToast < 1500) return;
  roLastToast = Date.now();
  toast(`Só ${owner} pode alterar as listas de ${owner}. Você pode ver.`);
}
// Rede de segurança do sync.js: só avisa se a pessoa acabou de tocar em algo (não nas gravações automáticas)
window.moemaDenied = (owner) => { if (Date.now() - roLastTouch < 2500) roSay(owner); };
function roPaint() {
  const med = area === 'medicamentos', shared = !!X_SHARED[area];
  const p = !med && !shared && roProfile(), m = med && roMed();
  document.body.classList.toggle('ro-p', p);
  document.body.classList.toggle('ro-m', m);
  let b = document.getElementById('roBadge');
  if (!b) { b = document.createElement('div'); b.id = 'roBadge'; b.className = 'ro-badge'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
  b.hidden = !(p || m);
  if (p || m) b.textContent = `👁 Só para ver · ${m ? 'medicamentos' : 'listas'} de ${m ? mdWho : profile}`;
}
function roBlocked(el) {
  const act = el.dataset.act;
  if (act === 'who') { const me = roMe(); return me && el.dataset.p !== me ? el.dataset.p : ''; }
  if (RO_M_ACTS.has(act)) return roMed() ? mdWho : '';
  if (roRcOpen && RO_RC_OPEN.has(act)) return '';
  if (RO_P_ACTS.has(act) || (RO_RC_ACTS.has(act) && !X_SHARED[area])) return roProfile() ? profile : '';
  return '';
}
document.addEventListener('click', (ev) => {
  roLastTouch = Date.now();
  setTimeout(roPaint, 0);
  const el = ev.target.closest && ev.target.closest('[data-act]');
  if (!el) return;
  const owner = roBlocked(el);
  if (owner) { ev.stopImmediatePropagation(); ev.preventDefault(); roSay(owner); }
}, true);
['keydown', 'input', 'change'].forEach((n) => document.addEventListener(n, () => { roLastTouch = Date.now(); }, true));
// Toques longos que alteram: mês de leitura, favoritar receita e foto de outra pessoa
document.addEventListener('pointerdown', (ev) => {
  roLastTouch = Date.now();
  const t = ev.target.closest ? ev.target : null;
  if (!t) return;
  const me = roMe();
  if (!me) return;
  const prof = t.closest('#profiles .profile');
  if ((prof && prof.dataset.p !== me)
    || (roProfile() && (t.closest('#d-shelf .pill[data-status="read"]') || (!X_SHARED[area] && t.closest('#rcGrid .rc-card'))))) ev.stopPropagation();
}, true);
if (window.moemaSync) moemaSync.onChange(() => setTimeout(roPaint, 0));
roPaint();
/* ---------- X de fechar sempre à vista ----------
   O X ficava no topo do conteúdo e sumia quando a tela abria rolada (iPhone). Agora ele sai de dentro do conteúdo
   e fica preso no canto do diálogo enquanto a tela rola. */
$$('dialog.modal').forEach((d) => {
  const fix = () => {
    const c = d.querySelector(':scope > * > .close');
    if (!c) return;
    d.querySelectorAll(':scope > .close').forEach((o) => o.remove());
    d.prepend(c);
    d.scrollTop = 0;
  };
  new MutationObserver(fix).observe(d, { childList: true, subtree: true });
  fix();
});
/* ---------- Metas que abatem sozinhas ----------
   'treinos': lê (só lê) o histórico do app Treinos Casagrande, que mora neste mesmo endereço, com o login que a
   pessoa já fez lá neste aparelho. 'livros': conta os livros que a pessoa marcou como lidos.
   Cada pessoa abate só as próprias metas. Cada lançamento guarda de onde veio (src), para não contar duas vezes. */
const TR = { key: 'AIzaSyBajf8IHC6VQ_NSrksyMHCkTfdHM-Zki6o', proj: 'treinos-casagrande' };
let trMsg = '', mtAutoBusy = false, trLast = 0;
const mtDay = (ms) => { const n = new Date(ms); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const mtFrom = (e) => e.book.autoFrom || (e.book.deadline ? e.book.deadline.slice(0, 4) + '-01-01' : mtDay(e.addedAt || Date.now()));
const mtPace = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const mtMe = () => (window.moemaSync && moemaSync.enabled() ? moemaSync.person() : '');
function mtAutoLabel(e) {
  const since = `desde ${mtFrom(e).split('-').reverse().join('/')}`;
  if (e.book.auto === 'livros') return `📚 Abate sozinho a cada livro marcado como lido, ${since}`;
  if (e.book.auto === 'corridas') {
    const c = [e.book.runKm ? `de ${xFmt(e.book.runKm)} km ou mais` : '', e.book.runPace ? `com pace até ${mtPace(e.book.runPace)}/km` : ''].filter(Boolean).join(' ');
    return `🏃 Abate sozinho a cada corrida ${c ? c + ' ' : ''}gravada no Treinos Casagrande, ${since}${trMsg && profile === mtMe() ? `<br>⚠️ ${esc(trMsg)}` : ''}`;
  }
  return `🏋️ Abate sozinho pelo Treinos Casagrande, ${since}${trMsg && profile === mtMe() ? `<br>⚠️ ${esc(trMsg)}` : ''}`;
}
const trUser = () => new Promise((res) => {
  let rq;
  try { rq = indexedDB.open('firebaseLocalStorageDb'); } catch { return res(null); }
  rq.onupgradeneeded = () => { try { rq.transaction.abort(); } catch { /* nada */ } }; // não cria o banco se ele não existir
  rq.onerror = () => res(null);
  rq.onsuccess = () => {
    const db = rq.result;
    if (!db.objectStoreNames.contains('firebaseLocalStorage')) { db.close(); return res(null); }
    const g = db.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').get(`firebase:authUser:${TR.key}:[DEFAULT]`);
    g.onsuccess = () => { db.close(); res((g.result && g.result.value) || null); };
    g.onerror = () => { db.close(); res(null); };
  };
});
async function trToken() {
  const u = await trUser(), m = u && u.stsTokenManager;
  if (!m || !m.refreshToken) return null;
  if (m.accessToken && m.expirationTime > Date.now() + 60000) return m.accessToken;
  const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${TR.key}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(m.refreshToken) });
  if (!r.ok) return null;
  return (await r.json()).id_token || null;
}
const trVal = (v) => (!v ? null : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
  : 'arrayValue' in v ? (v.arrayValue.values || []).map(trVal) : 'mapValue' in v ? trObj(v.mapValue.fields) : null);
const trObj = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, trVal(v)]));
async function trQuery(tok, col, field, from, sel) {
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${TR.proj}/databases/(default)/documents:runQuery`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: col }], where: { fieldFilter: { field: { fieldPath: field }, op: 'GREATER_THAN_OR_EQUAL', value: { stringValue: from } } }, select: { fields: sel.map((f) => ({ fieldPath: f })) } } }),
  });
  if (!r.ok) throw new Error('treinos ' + r.status);
  return (await r.json()).filter((x) => x.document).map((x) => ({ ...trObj(x.document.fields), id: x.document.name.split('/').pop() }));
}
// Tudo o que aparece no Histórico do Treinos para a pessoa: treinos concluídos, bike, corridas, atividades e domingos
async function trItems(who, from) {
  const tok = await trToken();
  if (!tok) return null;
  const q = who.toLowerCase(), out = [], sess = who === 'Alice' ? 'alice_sessoes' : 'sessoes';
  const add = (col, id, day) => { day = String(day || '').slice(0, 10); if (day >= from) out.push({ src: `${col}:${id}`, at: new Date(day + 'T12:00').getTime() }); };
  const jobs = [
    trQuery(tok, sess, 'data', from, ['data', 'concluida']).then((l) => l.forEach((s) => s.concluida && add(sess, s.id, s.data))),
    trQuery(tok, 'bike', 'data', from, ['data', 'pessoa']).then((l) => l.forEach((b) => b.pessoa === q && add('bike', b.id, b.data))),
    trQuery(tok, 'domingo_hist', 'inicio', from, ['data', 'inicio', 'jog']).then((l) => l.forEach((h) => (Array.isArray(h.jog) ? h.jog : []).some((j) => xNorm(j && j.nome).trim().split(/\s+/)[0] === q) && add('domingo', h.id, mtDay(new Date(h.inicio).getTime() || Date.now())))),
  ];
  if (who === 'Marco') jobs.push(trQuery(tok, 'corridas', 'data', from, ['data', 'pessoa', 'km']).then((l) => l.forEach((c) => (c.pessoa || 'marco') === 'marco' && +c.km && add('corridas', c.id, c.data))));
  if (who === 'Alice') jobs.push(trQuery(tok, 'atividades', 'data', from, ['data', 'min']).then((l) => l.forEach((a) => +a.min && add('atividades', a.id, a.data))));
  await Promise.all(jobs);
  return out;
}
// Corridas da pessoa gravadas no Treinos (vêm do Strava ou do relógio), com distância e tempo para conferir o pace
async function trRuns(who, from) {
  const tok = await trToken();
  if (!tok) return null;
  const q = who.toLowerCase();
  return (await trQuery(tok, 'corridas', 'data', from, ['data', 'pessoa', 'km', 'seg'])).filter((c) => (c.pessoa || 'marco') === q && +c.km)
    .map((c) => ({ src: 'corrida:' + c.id, at: new Date(String(c.data).slice(0, 10) + 'T12:00').getTime(), km: +c.km, seg: +c.seg || 0 }));
}
// A corrida vale para a meta? Distância com 100 m de folga (o GPS marca 9,98 numa prova de 10 km); pace em segundos inteiros
const mtRunOk = (b, i) => (!b.runKm || i.km >= b.runKm - 0.1) && (!b.runPace || (i.seg > 0 && Math.floor(i.seg / i.km) <= b.runPace));
function mtBookItems(who) {
  return Object.values(loadJSON(`moema.estante.v1.${who}`, {})).filter((e) => e && e.book && e.status === 'read' && e.finishedAt).map((e) => ({ src: 'livro:' + e.book.id, at: e.finishedAt }));
}
async function mtAutoSync(say, onlyLocal) {
  // Abate as metas automáticas de TODAS as pessoas, não só de quem está usando o aparelho: assim basta um aparelho que
  // consiga ler o Treinos Casagrande (por exemplo o do Marco) para as metas da Moema e da Alice também andarem.
  // Cada lançamento guarda de onde veio (src), então dois aparelhos fazendo a mesma conta não contam duas vezes.
  const me = mtMe();
  if (!PROFILES.includes(me) || mtAutoBusy) return;
  mtAutoBusy = true;
  let plusMe = 0, doneMe = false, anyChange = false;
  try {
    for (const who of PROFILES) {
      const key = xKey('metas', who), autos = () => Object.values(loadJSON(key, {})).filter((e) => e && e.book && e.book.auto);
      const kinds = new Set(autos().map((e) => e.book.auto));
      if (!kinds.size) continue;
      const src = {};
      if (kinds.has('livros')) src.livros = mtBookItems(who);
      const net = ['treinos', 'corridas'].filter((k) => kinds.has(k));
      if (net.length && !onlyLocal) {
        trLast = Date.now();
        try {
          for (const k of net) {
            const from = autos().filter((e) => e.book.auto === k).map(mtFrom).sort()[0];
            src[k] = k === 'treinos' ? await trItems(who, from) : await trRuns(who, from);
          }
          if (who === me) trMsg = src[net[0]] ? '' : 'Abra o app Treinos Casagrande neste aparelho e entre com a sua conta, para a contagem funcionar aqui.';
        } catch { if (who === me) trMsg = 'Não consegui ler o Treinos Casagrande agora. Tento de novo na próxima vez que o app abrir.'; }
      }
      const all = loadJSON(key, {});
      let changed = false, plus = 0, doneNow = false;
      for (const e of Object.values(all)) {
        const items = e && e.book && src[e.book.auto];
        if (!items) continue;
        const f = new Date(mtFrom(e) + 'T00:00').getTime(), want = new Map(items.filter((i) => i.at >= f && (e.book.auto !== 'corridas' || mtRunOk(e.book, i))).map((i) => [i.src, i]));
        const log = e.log || [], have = new Set(log.filter((l) => l.src).map((l) => l.src));
        const keep = log.filter((l) => !l.src || want.has(l.src)), add = [...want.values()].filter((i) => !have.has(i.src)).map((i) => ({ at: i.at, q: 1, src: i.src }));
        const gone = log.length - keep.length;
        if (!add.length && !gone) continue;
        const t = Number(e.book.target) || 0;
        e.log = keep.concat(add);
        e.cur = Math.max(0, Math.round(((Number(e.cur) || 0) + add.length - gone) * 100) / 100);
        if (t && e.cur >= t && !e.done) { e.done = true; e.doneAt = Date.now(); doneNow = true; }
        else if (t && e.cur < t && e.done && gone) { e.done = false; delete e.doneAt; }
        e.updatedAt = Date.now();
        changed = true; plus += add.length;
      }
      if (changed) {
        if (who === me) localStorage.setItem(key, JSON.stringify(all)); else sysWrite(key, JSON.stringify(all));   // gravação automática na lista de outra pessoa
        anyChange = true;
        if (who === me) { plusMe = plus; doneMe = doneNow; }
      }
    }
    if (anyChange) {
      if (doneMe) toast('🎉 Meta concluída!');
      else if (say && plusMe) toast(plusMe === 1 ? 'Meta: 1 lançamento novo abatido sozinho' : `Meta: ${plusMe} lançamentos novos abatidos sozinhos`);
    }
  } catch { /* fica para a próxima */ }
  mtAutoBusy = false;
  if (area === 'metas') renderGoalsX();
}
if (window.moemaSync) {
  moemaSync.whenReady().then(() => mtAutoSync(true));
  // livro marcado como lido: confere logo depois do toque (só dados deste aparelho, sem internet)
  let mtT = 0;
  document.addEventListener('click', () => { clearTimeout(mtT); mtT = setTimeout(() => mtAutoSync(true, Date.now() - trLast < 120000), 900); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - trLast > 120000) mtAutoSync(true); });
}
/* ---------- Editar a receita de outra pessoa: segurar o botão Editar por 2 segundos ----------
   Nas receitas de outro perfil o Editar comum some; aparece este, que só abre a edição depois de 2 s segurado. */
(() => {
  let t = 0, el = null, swallow = false;
  const stop = () => { clearTimeout(t); t = 0; if (el) el.classList.remove('holding'); el = null; };
  document.addEventListener('pointerdown', (ev) => {
    const b = ev.target.closest && ev.target.closest('.rc-hold');
    if (!b) return;
    stop(); el = b; b.classList.add('holding');
    const id = b.dataset.holdId;
    t = setTimeout(() => { stop(); swallow = true; roRcOpen = true; document.body.classList.add('ro-edit'); recipeForm(id); }, 2000);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => document.addEventListener(n, (ev) => { if (el && (n !== 'pointerleave' || ev.target === el)) stop(); if (swallow && n !== 'pointerleave') setTimeout(() => { swallow = false; }, 400); }, true));
  document.addEventListener('contextmenu', (ev) => { if (ev.target.closest && ev.target.closest('.rc-hold')) ev.preventDefault(); });
  document.addEventListener('click', (ev) => {
    if (swallow) { swallow = false; ev.stopPropagation(); ev.preventDefault(); return; } // o toque que soltou o botão não clica no formulário
    if (ev.target.closest && ev.target.closest('.rc-hold')) toast('Segure o botão por 2 segundos para editar.');
  }, true);
  const dlg = $('#xdlg');
  if (dlg) dlg.addEventListener('close', () => { roRcOpen = false; document.body.classList.remove('ro-edit'); });
})();