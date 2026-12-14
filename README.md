# 📚 Listas de Moca

**Quatro seções, escolhidas na abertura animada:** 📚 Livros, 📺 Séries, 🌸 Doramas e 🎬 Filmes. Em cada uma, cada pessoa tem a sua lista de interesse ("Quero ver" / "Assistindo" / "Já vi", ou "Desejo" / "Lendo" / "Lido" nos livros), avaliação de 1 a 5 estrelas, etiquetas, anotações, meta do ano e sorteio do próximo. Séries, doramas e filmes vêm da Wikipédia em português (nome, cartaz e texto), com links de onde assistir. Toque no nome do app, no canto, para voltar à abertura.

App para **catalogar, ler, ouvir e escolher o próximo livro**.

## O que ele faz

- **Descobrir:** busca em milhões de livros (Google Books + Open Library), com **capa, sinopse**, ano, páginas, editora e ISBN. Tem atalhos por gênero e o filtro "Só grátis".
- **Onde conseguir:** cada livro mostra
  - ⬇️ **Baixar grátis**, só de fontes legais: Google Books, Project Gutenberg e Internet Archive (domínio público ou liberado pelo autor/editora);
  - 📖 **Ler online / emprestar** (prévia no Google Books, empréstimo na Open Library, grátis no Apple Books);
  - 🛒 **Comprar:** Apple Books (com preço), Google Play Livros, Amazon (físico e Kindle), Skeelo, Estante Virtual e comparação no Google Shopping.
- **Ler no app:** abre **EPUB, Kindle sem proteção (MOBI, AZW, AZW3), PDF, FB2, CBZ e TXT** e **guarda sozinho onde você parou**. Tem sumário, tamanho da letra e tema claro, sépia ou escuro.
- **🔊 Ouvir:** botão que lê o livro em voz alta com a voz do aparelho, enquanto estiver ligado. Lê o **trecho selecionado**, **só a página** ou **o livro inteiro** (virando as páginas sozinho), com ajuste de velocidade.
- **Uma estante para cada pessoa:** **Moema**, **Alice** e **Marco** têm estantes separadas (botões no topo), cada uma com seus desejos, leituras, notas, meta e posição de leitura. Para mudar os nomes, altere a linha `const PROFILES = ['Moema', 'Alice', 'Marco'];` no `app.js`. Para colocar a **foto** de cada pessoa, segure o círculo com a letra por 3 segundos e solte; a foto fica salva no aparelho.
- **Estante:** status *Desejo / Lendo / Lido*, nota de 1 a 5 estrelas, anotações, etiquetas, progresso e **meta de leitura do ano**.
- **📋 Importar lista de títulos:** cole a lista dos seus livros do Kindle, Apple Books, Google Play Livros, Skeelo etc. (um por linha) e o app busca capa e sinopse de cada um.
- **🎲 Escolher próximo livro:** sorteia um livro da lista "Quero ler", com filtro de tamanho.
- **Backup:** exporte e importe sua estante em um arquivo `.json`.
- **Funciona como app (PWA):** dá para instalar no celular ou no computador.

### Limites importantes (para não ter surpresa)

- **Livros comprados na Amazon/Kindle, Apple Books, Google Play e Skeelo têm trava (DRM)** e só abrem nos aplicativos oficiais. O leitor abre arquivos **sem proteção**.
- **Kindle, Apple Books e Skeelo não deixam outros apps lerem a sua biblioteca.** Por isso a importação é por lista de títulos colada (veja abaixo como copiar a lista de cada um).
- Sua estante e os arquivos dos livros ficam salvos **no próprio navegador/aparelho**. O backup `.json` leva a estante (status, notas, posição de leitura), **mas não os arquivos dos livros**.
- A voz do "Ouvir" é a do aparelho (a qualidade varia; no celular costuma ser melhor). Em PDF digitalizado (só imagem) não há texto para ler.

### Como copiar a lista de livros de cada loja

- **Kindle:** acesse `amazon.com.br` → *Conta* → **Conteúdo e dispositivos** → *Livros*. Selecione os títulos na página, copie e cole no app.
- **Google Play Livros:** acesse `play.google.com/books` → **Sua biblioteca** e copie os títulos.
- **Apple Books:** no Mac, abra o app Livros → *Biblioteca* → visualização em lista, selecione tudo e copie.
- **Skeelo:** abra a sua estante no app e digite/cole os títulos.

Não precisa limpar o texto com capricho: o app ignora numeração e linhas repetidas. O que ele não encontrar entra na estante só com o título.

---

## 🚀 Instalação pelo GitHub (GitHub Pages), sem instalar nada no computador

1. Crie uma conta em <https://github.com> (se ainda não tiver).
2. Clique em **+ → New repository**.
   - Nome: `livros-de-moema`
   - Marque **Public**
   - Clique em **Create repository**.
3. Na página do repositório, clique em **uploading an existing file** (ou **Add file → Upload files**).
4. Arraste **todos os arquivos desta pasta**:
   `index.html`, `style.css`, `app.js`, `reader.js`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `README.md`
   e clique em **Commit changes**.
5. Vá em **Settings → Pages**.
   - Em **Source**, escolha **Deploy from a branch**.
   - Em **Branch**, escolha **main** e a pasta **/ (root)** e clique em **Save**.
6. Espere 1 ou 2 minutos e atualize a página. O endereço do app aparece no topo:
   `https://SEU-USUARIO.github.io/livros-de-moema/`

### 📱 Instalar no celular
- **Android (Chrome):** abra o endereço → menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
- **iPhone (Safari):** abra o endereço → botão Compartilhar → **Adicionar à Tela de Início**.

### 💻 Instalar no computador
No Chrome ou Edge, abra o endereço e clique no ícone de **instalar** na barra de endereços.

### 🔄 Atualizar o app depois
Envie os arquivos novos com **Add file → Upload files** (eles substituem os antigos). O GitHub Pages publica a nova versão sozinho em 1 ou 2 minutos.

---

## 🔑 Chave do Google Books (opcional, recomendado)

Sem chave, o Google Books usa uma cota gratuita **compartilhada** que às vezes acaba no dia. Quando isso acontece, o app troca sozinho para a Open Library, mas aí aparecem menos títulos em português. Para ter sua própria cota (gratuita, 1.000 buscas por dia):

1. Acesse <https://console.cloud.google.com/>, crie um projeto e ative a **Books API** (APIs e serviços → Biblioteca → "Books API" → Ativar).
2. Em **Credenciais → Criar credenciais → Chave de API**.
3. Em **Restrições do aplicativo**, escolha **Sites (referenciadores HTTP)** e adicione `https://SEU-USUARIO.github.io/*`. Assim só o seu site consegue usar a chave.
4. Em **Restrições de API**, escolha só a **Books API**.
5. No arquivo `app.js`, cole a chave na linha `const GOOGLE_API_KEY = '';` (entre as aspas) e envie o arquivo de novo para o GitHub.

---

## Usando com Git (opcional, para quem tem Git instalado)

```bash
git clone https://github.com/SEU-USUARIO/livros-de-moema.git
cd livros-de-moema
# edite os arquivos…
git add .
git commit -m "Atualiza app"
git push
```

Para testar no computador antes de publicar, rode um servidor simples dentro da pasta e abra `http://localhost:8000`:

```bash
python -m http.server 8000
```

---

## Créditos
- [Google Books API](https://developers.google.com/books), [Open Library](https://openlibrary.org/developers/api) / [Internet Archive](https://archive.org), [Gutendex](https://gutendex.com) / [Project Gutenberg](https://www.gutenberg.org) e [iTunes Search API](https://performance-partners.apple.com/search-api) (Apple Books): dados, capas, sinopses e links.
- [foliate-js](https://github.com/johnfactotum/foliate-js) (licença MIT): motor do leitor de e-books, carregado pela internet no primeiro uso.

Os links de compra levam à página ou à busca do livro em cada loja. Preços e disponibilidade são das lojas.
