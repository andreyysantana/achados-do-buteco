# Achados do Buteco — Especificação de Design (UI)

Fecha a Fase 1 (Fundação) no lado de Design. Base visual: **PR #49 do Roboteco** (tokens e
componentes). Tokens, tipografia, cores e regras de uso estão em [`DESIGN-TOKENS.md`](./DESIGN-TOKENS.md).
Este documento define **telas, estados, hierarquia, comportamento responsivo e acessibilidade** para o
Front-end implementar.

Escopo: telas públicas (`/`, `/produtos`, `/produtos/[slug]`, `/guias`, `/guias/[slug]`, `/entrar`,
`/privacidade`), área de membros (`/minha-area` + favoritos + sugestões) e painel de moderação
(`/admin` + produtos, ofertas, guias, revisão).

---

## 0. Direção visual e princípios

- **Neutro com assinatura laranja.** Superfícies zinc, botões neutros, texto alto contraste. Laranja
  só em marca, item de nav ativo, foco, série destacada do gráfico e texto pontual.
- **Profundidade discreta.** Borda define o card; sombra só em overlay (toast/dropdown/diálogo).
- **Conteúdo primeiro.** O produto/oferta é o herói; UI recua. Sem grades de cards “ícone+título+frase”.
- **Estado é ícone + texto + cor**, nunca cor sozinha.
- **Um primário por tela/card.** Rótulo é verbo (“Ver na loja”, “Salvar produto”).
- **Mobile é requisito**, não adaptação: leitura confortável, alvos ≥44 px, uma coluna.
- Dados fictícios de demonstração devem ser sinalizados (ex.: selo “dados de demonstração” discreto
  no rodapé/home quando `DEMO=true`).

---

## 1. Shell, grid e breakpoints

### 1.1 Breakpoints (alinhados ao PR #49)

| Nome | Largura | Uso |
| --- | --- | --- |
| Mobile | `≤ 760px` | 1 coluna; nav em menu; admin sem rail |
| Tablet | `761–1180px` | 2 colunas de catálogo; admin rail ainda visível |
| Desktop | `≥ 1181px` | 3 colunas de catálogo; KPI até 5 por linha |

### 1.2 Grid e container

- Grid base de 4 px; espaçamento só da escala (`DESIGN-TOKENS.md` §3).
- Container público: `max-width: 1120px`, padding lateral `--space-32` no desktop e `--space-16` no
  mobile; centralizado.
- Container admin: `max-width: 1280px`, padding `--space-32`/`--space-16` (igual `panel.css .wrap`).
- Colunas de conteúdo: `minmax(0, 2fr) minmax(0, 1fr)` para listas+aside (desktop), empilhando no
  tablet.

### 1.3 Shell público (todas as páginas públicas)

```
┌──────────────────────────────────────────────────────────────┐
│ [logo Achados]   Produtos  Guias          [busca]  [Entrar]  │  header 56px, sticky
├──────────────────────────────────────────────────────────────┤
│  <main> conteúdo …                                           │
├──────────────────────────────────────────────────────────────┤
│ Logo · links (Produtos, Guias, Privacidade, Discord) · nota   │  footer
│ afiliado · "dados de demonstração"                            │
└──────────────────────────────────────────────────────────────┘
```

- **Header** (`height: 56px`, `border-bottom --border-default`, fundo `--bg-base` ou `--bg-surface`,
  sticky, `z-index` abaixo de overlays):
  - Esquerda: logo (SVG) + nome “Achados do Boteco” como `aria-label` do link para `/`.
  - Centro/esquerda no desktop: nav `Produtos`, `Guias`, com item ativo (`aria-current="page"`,
    ícone/dot laranja ou sublinhado).
  - Direita: botão de busca (ícone, 32 px) que abre campo inline; botão `Entrar` (secundário) ou, logado,
    avatar/menu de conta.
  - Mobile (≤760): logo + ícone de menu (`aria-expanded`, `aria-controls`) + ícone de busca. Menu vira
    painel/drawer; “Entrar” move para dentro do menu.
- **Footer**: colunas de links, aviso de afiliado (“Este site usa links de afiliado…”), link
  `Privacidade`, link do Discord/convite (se configurado), copyright. No mobile, empilha.
- **Skip link**: “Pular para o conteúdo” como primeiro foco, visível só em `:focus-visible`, levando a
  `<main id="conteudo">`.
- **Banner de demonstração**: faixa fina `--bg-raised`, texto `--text-muted`, só quando `DEMO`.

### 1.4 Shell admin (todas as páginas `/admin`)

Reaproveita o app shell do PR:

```
[rail 232px]  [topbar 56px]
  marca        [ Página atual ] [busca] [tema] [avatar]
  nav          ┌────────────────────────────────────┐
    Visão geral │ conteúdo (wrap, cards, tabelas)    │
    Produtos    │                                    │
    Ofertas     │                                    │
    Guias       │                                    │
    Revisão     │                                    │
  rodapé do rail└────────────────────────────────────┘
```

- **Rail** (`232px`, sticky, `border-right`, `--bg-base`): marca + versão, nav com `aria-label="Admin"`,
  item ativo `--bg-raised` + ícone `--brand-orange`, contador de pendências (badge `--red-soft`/
  `--red`) com `aria-label` (“12 pendentes”). Rodapé: link “Ver site”.
- **Topbar** sticky: nome da página, busca (esconde ≤760), botão de tema (sol/lua, `aria-label`
  “Alternar tema”), avatar/menu de conta.
- **Mobile ≤760**: rail some; vira `<nav>` acessível por botão de menu no topbar. Tabelas ganham
  scroll horizontal (`.tblwrap`) ou viram cartões empilhados.
- Toda página admin exige estado de **acesso negado** (sem sessão → CTA entrar; sessão sem cargo →
  mensagem + link para o Discord).

### 1.5 Configuração de rolagem e foco

- Foco ao trocar de rota: mover para `<h1>` (com `tabindex="-1"`) e anunciar via `aria-live` quando a
  navegação for client-side.
- Não usar scroll horizontal no corpo; só em tabela/gráfico contido.

---

## 2. Componentes compartilhados e estados globais

### 2.1 Padrões de estado (valem em toda a aplicação)

Todo **resultado de dados** tem 4 estados distintos. A diferença entre “vazio” e “sem resultado” é
obrigatória.

| Estado | Quando | Visual | Texto/ação |
| --- | --- | --- | --- |
| **Carregando** | Busca/render inicial | **Skeleton** (`.sk`) com a forma do conteúdo; nunca spinner na lista. `aria-busy="true"` na região, `aria-live="polite"` para o anúncio final | — |
| **Vazio (sem dados)** | Existe domínio, mas nada cadastrado ainda | `.empty`: tile de ícone + título + frase neutra | Ex.: “Ainda não há produtos publicados.” (sem CTA enganoso) |
| **Sem resultado (filtro/busca)** | Há dados, mas filtro não casa | `.empty`: ícone de busca + “Nada com esse filtro” | CTA **“Limpar filtros”** (restaura `/produtos`) |
| **Erro** | Falha de carregamento | Card com ícone `alert`, `role="alert"` | “Não foi possível carregar. **Tentar de novo**” (refaz a consulta) |

Regras:
- `role="alert"` só em erro que interrompe; sucesso/informação usam `role="status"`.
- Skeleton respeita `prefers-reduced-motion` (sem pulso).
- Em ações protegidas: estados próprios “precisa entrar”, “sem vínculo”, “sem permissão” (ver §3.6).

### 2.2 Card de produto (catálogo/home)

- Estrutura: imagem autorizada (aspect ~4:3, `radius-lg`, fundo `--bg-raised`, `loading="lazy"`,
  `alt` descritivo) → categoria (caption `--text-subtle`) → título (Heading 15/24, 2 linhas máx.,
  `line-clamp`) → metadados: nº de ofertas ativas e menor preço (Mono `.num`) → estado da oferta (tag).
- Card inteiro é um link para `/produtos/[slug]` (`::after` cobre o card) → foco único, hover no card,
  botão secundário “Ver ofertas” opcional **sem** duplicar link.
- Sem imagem: placeholder com ícone/tile e alt vazio; nunca quebrar layout.
- Oferta encerrada: card continua visível se houver histórico, sem “Ver na loja”.

### 2.3 Seletor de variante e de oferta (página de produto)

- **Variante**: grupo de botões/rádio (`role="radiogroup"` ou `select` nativo no mobile) com
  `aria-label="Variante"`. Trocar variante reescreve `?variante=` (link compartilhável) e filtra
  ofertas/série.
- **Oferta**: lista de opções (loja + preço + estado) com seleção única; a ação “Ver na loja” referencia
  **a oferta selecionada**. Cada oferta mostra: loja, preço/condição, tag de estado (ativa/em revisão/
  encerrada) e selo afiliado.
- Estado “encerrada”: mantém histórico, remove botão de compra, exibe “Oferta encerrada em <data>” e
  “Ver outras ofertas ativas”.

### 2.4 Gráfico de histórico de preço (acessível)

- Um gráfico por oferta+variante selecionadas. Série principal em `--chart-highlight`; referência
  (menor preço do período) em `--chart-context`; grade `--chart-grid`; eixos em mono `--chart-axis`.
- Cabeçalho do gráfico: período (30/90 dias, segmented), **última verificação**, **menor preço no
  período**. Valores com condições (frete/Pix/cupom) quando houver.
- **Alternativa textual obrigatória**: o SVG/Canvas tem `role="img"` + `aria-label` resumindo a série
  (“Preço variou entre R$ X e R$ Y entre dd/mm e dd/mm; menor em dd/mm”). Além disso, um botão
  “Ver dados” expande uma **tabela** (`<table>`) com data, preço, condição e fonte, ligada ao gráfico
  (`aria-describedby`), e um resumo em lista. A tabela é o que leitores de tela e teclado realmente
  consomem.
- Estados do gráfico:
  - **Sem registros**: “Sem histórico ainda. Confira o preço atual na loja.” (sem eixo vazio).
  - **Um registro**: mostra valor + data, não um gráfico de ponto único.
  - **Desatualizado**: faixa `--status-warning` “Última verificação em <data>” + ícone.
  - **Série disponível**: gráfico + tabela; lacunas (falhas de coleta) aparecem como trecho
    pontilhado/ausente, com nota.
- Navegação por teclado: períodos e “Ver dados” focáveis; não depender de hover para ler valor
  (tooltip é complemento, `aria-hidden`, com os valores também na tabela).

### 2.5 Busca e filtros (catálogo)

- Busca (`?q=`): input com rótulo visível (ou `sr-only`), ícone de lupa, placeholder “Buscar por nome ou
  modelo”. Debounce ~300 ms; submit também funciona (Enter). Limpar via botão “×” com `aria-label`.
- Filtros categoria/loja (`?categoria=`, `?loja=`): desktop em barra lateral ou linha de chips;
  mobile em botão “Filtros” (`aria-expanded`) que abre painel/drawer com aplicar/limpar.
- Filtros aplicados = “chips” removíveis (botão com `aria-label` “Remover filtro Categoria: monitores”).
- Contagem de resultados anunciada em `aria-live="polite"` (“12 produtos”). Paginação (`?pagina=`)
  com “Anterior/Próxima” desabilitados nos extremos e `aria-current="page"`.
- Toda mudança de filtro atualiza a URL e é anunciavelmente refletida; “Limpar filtros” também limpa a
  URL.

### 2.6 Tipografia de dados e preço

- Preço principal: Metric/Mono, `tabular-nums`, `--text-default`. “Menor preço em 30 dias” como
  caption `--text-muted`.
- Selo afiliado: inline junto à ação, `--brand-orange-text` + ícone `link`, texto “link de afiliado”
  (não depender de cor).

---

## 3. Especificação por tela

> Convenção: “Desktop” = ≥1181 px; “Mobile” = ≤760 px; “Tablet” = intermediário salvo indicação.

### 3.1 `/` — Home

- **Objetivo:** orientar a primeira escolha e levar a guias/produtos.
- **Hierarquia:** (1) H1 de marca + frase curta; (2) **Guia em destaque**; (3) busca saliente;
  (4) categorias; (5) achados recentes.
- **Layout desktop:**
  - Faixa hero: H1 Display + subtítulo Small; campo de busca central; abaixo, até 4 chips de categoria.
  - Bloco “Guia em destaque”: card largo (2/3) com selo `--brand-orange-subtle` “Guia em destaque”,
    título, resumo e CTA “Ler guia”; aside (1/3) com 2–3 produtos citados no guia (card compacto).
  - Grade “Achados recentes”: 3 colunas (desktop) de cards de produto.
- **Layout mobile:** hero empilha; busca full-width; guia em destaque 1 coluna; produtos em 1 coluna
  (cards horizontais compactos) ou 2 colunas se a largura permitir; categorias roláveis horizontalmente.
- **Componentes:** header/footer, busca, chips de categoria, card de guia destaque, card de produto,
  badges.
- **Estados:**
  - Carregando: skeleton do hero de guia + grade de 6 cards.
  - Vazio: sem guias/produtos publicados → `.empty` “O catálogo está começando. Volte em breve.”
  - Erro: card de erro com “Tentar de novo”.
  - Sem resultado: não se aplica (sem busca na própria home); busca leva a `/produtos?q=`.
- **Acessibilidade:** H1 único; landmarks `header/nav/main/footer`; ordem de foco hero→guia→produtos;
  imagens com alt; contraste AA.

### 3.2 `/produtos` — Catálogo

- **Objetivo:** encontrar e filtrar produtos; URL compartilhável com a seleção.
- **Hierarquia:** H1 “Produtos” + contagem → barra de busca/filtros → grade → paginação.
- **Layout desktop:** container 1120 px; linha de busca no topo; grid `aside 240px (filtros) + conteúdo`
  ou barra de chips acima da grade (preferir chips + “Filtros” para caber 3 colunas). Grade de 3
  colunas de cards; paginação inferior.
- **Layout mobile:** busca full-width; botão “Filtros (n)” abre drawer; chips aplicados abaixo; grade 1
  coluna (≥ 520 px pode ir a 2); paginação ou “Carregar mais”.
- **Componentes:** cards de produto, chips de filtro, segmented/paginação, empty/skeleton/erro.
- **Estados:**
  - Carregando: skeleton de 6 cards + skeleton do cabeçalho de contagem.
  - Vazio (nenhum produto cadastrado): “Ainda não há produtos publicados.”
  - Sem resultado (filtro/busca): “Nada encontrado para ‘<termo>’” + CTA “Limpar filtros”.
  - Erro: card com retry preservando os filtros.
- **Acessibilidade:** filtros como grupo rotulado; `aria-live` na contagem; chips removíveis com
  `aria-label` claro; foco não “salta” ao aplicar filtro (foco permanece no gatilho; resultados
  anunciados); cards = 1 alvo de foco cada; teclado alcança filtros, grade e paginação.

### 3.3 `/produtos/[slug]` — Página de produto (prioridade)

- **Objetivo:** decidir; comparar ofertas; consultar histórico; sair para a loja.
- **Hierarquia:** (1) breadcrumb; (2) foto + identidade + preço/estado; (3) ação principal “Ver na loja”
  + selo afiliado; (4) variantes; (5) ofertas; (6) histórico; (7) “pontos a conferir”.
- **Layout desktop (2 colunas):**
  - Coluna esquerda (2fr): breadcrumb `Home / Produtos / Categoria / Produto`; galeria/foto (bloco);
    abaixo, seção “Pontos a conferir” (lista) e “Por que recomendamos” (texto editorial curto).
  - Coluna direita (1fr, sticky no desktop): título (H1 Title/Display), categoria, variante (radiogroup),
    **preço-herói** (Metric) com condição, tag de estado da oferta, seletor de oferta (lista), CTA
    primário “Ver na loja” (link externo `rel="nofollow sponsored noopener"`, com ícone externo e
    `aria-label` “Ver na loja — abre <loja> em nova aba”), selo “link de afiliado”.
  - Abaixo (largura total): **Histórico de preço** (card, §2.4) alinhado à oferta selecionada;
    “Outras ofertas” quando houver; produtos relacionados (opcional, guias).
- **Mobile:** uma coluna; foto → título → preço/estado → variante → oferta → CTA (sticky bar inferior com
  preço + “Ver na loja”); histórico depois; “Pontos a conferir” abaixo. CTA sticky respeita
  `safe-area-inset-bottom`.
- **Componentes:** breadcrumb, galeria, seletor de variante/oferta, tags de estado, CTA, gráfico +
  tabela, faixa afiliado.
- **Estados:**
  - Carregando: skeleton (foto + linhas + botão) mantendo layout.
  - Produto inexistente/despublicado: página 404 amigável “Produto não encontrado” + links para
    `/produtos` e guias.
  - Oferta encerrada: sem CTA de compra; “Oferta encerrada em <data>”; histórico permanece (se
    permitido); demais ofertas ativas listadas.
  - Sem oferta ativa: “Sem ofertas ativas agora” + histórico (se houver) + “Ver produtos parecidos”.
  - Histórico: 4 estados (§2.4).
  - Erro de dados: card com retry na coluna de oferta e no histórico separadamente.
- **Acessibilidade:** H1 = nome do produto; variante/oferta como grupos rotulados; mudança de seleção
  anunciada (`aria-live`) e refletida na URL; CTA com aviso de nova aba; gráfico com alternativa
  textual + tabela; “Pontos a conferir” como lista semântica; foco visível em todos os controles;
  contraste AA; alvos ≥44 px no mobile. **Metadados SEO/OG** (título, descrição, imagem) coerentes com
  a variante selecionada.

### 3.4 `/guias` — Lista de guias

- **Objetivo:** navegar por recomendações editoriais.
- **Hierarquia:** H1 “Guias” + subtítulo → lista de cards de guia (título = conclusão, resumo, nº de
  produtos, data).
- **Layout desktop:** 2 colunas de cards largos (ou 1 coluna de cards horizontais com thumbnail à
  esquerda). Card: thumbnail (opcional), título (Heading/Title), resumo (Small), metadados (caption:
  “5 produtos · atualizado em dd/mm”).
- **Mobile:** 1 coluna; cards empilhados; thumbnail no topo.
- **Componentes:** card de guia, badges “em destaque” (opcional), paginação se necessário.
- **Estados:** carregando (skeleton de 4 cards), vazio (“Nenhum guia publicado ainda”), erro (retry).
  Sem resultado de busca se houver filtro no futuro.
- **Acessibilidade:** cada card é um link único com `aria-label` do título; lista semântica `<ul>`/
  artigos; datas em `<time datetime>`.

### 3.5 `/guias/[slug]` — Guia

- **Objetivo:** responder uma necessidade de compra e encaminhar aos produtos.
- **Hierarquia:** breadcrumb; H1/Título do guia; resumo/lede; data de atualização; sumário (opcional
  para guias longos); seções editoriais; **produtos recomendados**; CTA de retorno ao catálogo.
- **Layout desktop:** coluna de leitura `max-width: 720px` centralizada; sumário “sticky” em aside no
  desktop largo; bloco “Produtos deste guia” em grade de 2–3 colunas abaixo do texto.
- **Mobile:** 1 coluna; sumário colapsável (`<details>`); produtos em 1 coluna; tipografia legível
  (Body 14/20, parágrafos com respiro `--space-16`).
- **Componentes:** prosa (headings hierárquicos), card de produto (compacto), notas de afiliado,
  breadcrumb.
- **Estados:** carregando (skeleton título+parágrafos), inexistente → 404 “Guia não encontrado”, erro
  (retry). Sem produtos vinculados: mensagem “Este guia ainda não tem produtos publicados.”
- **Acessibilidade:** hierarquia de headings correta (`h1`→`h2`→`h3`, sem pular), links com texto
  significativo, imagens com alt, contraste AA, largura de linha ~65–75 caracteres. Datas em `<time>`.

### 3.6 `/entrar` — Login Discord

- **Objetivo:** iniciar OAuth e comunicar claramente cada estado de acesso.
- **Layout:** card central (max 400 px) sobre `--bg-base`; marca; H1 “Entrar no Achados do Boteco”;
  texto curto do que o login libera (favoritos, sugestões, avisos); botão primário “Entrar com Discord”
  (com ícone do Discord); link “Continuar sem entrar” → catálogo; link privacidade.
- **Estados (cada um com ícone+texto, não só cor):**
  - **Inicial:** convite ao login.
  - **Redirecionando/aguardando:** botão em loading (disabled + `aria-busy`), texto “Conectando ao
    Discord…”.
  - **Membro confirmado:** redireciona para `/minha-area` (ou destino original) com toast “Bem-vindo”.
  - **Conta fora da comunidade:** informa “Sua conta não está no servidor do Buteco” + botão “Abrir
    convite” (quando configurado) + “Continuar vendo o catálogo”.
  - **Discord indisponível/erro:** `role="alert"` “Não foi possível falar com o Discord agora” +
    “Tentar de novo” + catálogo disponível.
  - **Confirmação expirada:** “Sua confirmação expirou, entre novamente.”
- **Mobile:** card ocupa largura com padding 16; botões full-width; alvos ≥44 px.
- **Acessibilidade:** botão com `aria-busy` durante OAuth; mensagens em `aria-live`; contraste AA; foco
  inicial no H1/botão; explicar que abre o Discord em nova etapa.

### 3.7 `/privacidade` — Aviso de privacidade

- **Objetivo:** transparência sobre dados (conta, vínculo, favoritos, sugestões, métricas).
- **Layout:** prosa em coluna de leitura (max 720 px), H1 + “Última atualização” em caption; seções com
  headings; índice opcional; canal de contato destacado; link para exclusão de dados.
- **Mobile:** 1 coluna; headings legíveis; tabelas (se houver) com scroll.
- **Componentes:** prosa, `<time>`, caixa de contato (`--bg-raised`).
- **Estados:** página estática (sem loading); se houver erro de carregamento de conteúdo dinâmico,
  mensagem discreta. 404 se rota errada.
- **Acessibilidade:** headings hierárquicos, links claros, contraste AA, idioma `lang="pt-BR"`.

### 3.8 `/minha-area` — Área de membros (hub)

- **Objetivo:** ponto de entrada de favoritos, sugestões e status da conta.
- **Layout:** shell público; H1 “Minha área”; cartão de conta (nome/avatar do Discord + estado do
  vínculo); navegação por abas/links: **Favoritos**, **Sugestões**; resumo (“3 favoritos, 1 sugestão em
  análise”).
- **Desktop:** conta + navegação lateral curta (ou tabs) + conteúdo.
- **Mobile:** tabs no topo roláveis; conteúdo empilhado.
- **Estados:** deslogado → CTA “Entrar com Discord”; sem vínculo → aviso + convite; carregando
  (skeleton); erro (retry).
- **Acessibilidade:** tabs com `role="tablist"`/`aria-selected` ou links com `aria-current`; foco
  visível; announce de contagens.

#### 3.8.1 `/minha-area/favoritos`

- Grade de cards de produto salvos; cada card tem botão “Remover dos favoritos” (`aria-label` com o
  nome do produto; desfazer via toast + “Desfazer”).
- **Estados:** vazio (“Você ainda não salvou nenhum achado”) com CTA “Explorar produtos”; carregando
  skeleton; erro retry; deslogado/sem vínculo (§3.8).
- **Mobile:** 1 coluna; botão de remover sempre alcançável (não só hover).
- **A11y:** favoritar/remover comunica estado (`aria-pressed` no toggle de favorito na página de
  produto; aqui botão de remover com confirmação leve+undo).

#### 3.8.2 `/minha-area/sugestoes`

- Formulário “Sugerir um produto”: nome/descrição (obrigatório), URL sugerida (opcional), categoria
  (opcional). Botão primário “Enviar sugestão”. Lista abaixo com as próprias sugestões e status
  (em análise / aprovada / recusada) com tag ícone+texto.
- **Estados:** carregando lista (skeleton); vazio (“Nenhuma sugestão enviada”); enviando (botão
  disabled+`aria-busy`); sucesso (toast “Sugestão enviada para revisão”); erro de validação (campo
  `aria-invalid`, mensagem `--status-danger`); erro de servidor (alerta + retry).
- **Mobile:** formulário 1 coluna, inputs full-width, alvos ≥44 px.
- **A11y:** rótulos associados, erros ligados ao campo (`aria-describedby`), foco no primeiro erro,
  mensagens em `aria-live`.

### 3.9 `/admin` — Visão geral (dashboard)

- **Objetivo:** mostrar filas e ofertas que precisam de ação.
- **Shell:** admin (§1.4).
- **Hierarquia:** H1 Display = **conclusão** da fila (“3 ofertas precisam de revisão; a mais antiga há
  2 dias”) → faixa de alertas (até 3, cada um com a ação que resolve) → **KPI** (até 5: produtos
  ativos, ofertas ativas, pendências de revisão, guias publicados, cliques da semana) → fila de revisão
  (tabela) + saúde/atividade.
- **Layout desktop:** `.cols` 2fr/1fr; KPI em `.metrics`; tabela “Fila de revisão” com colunas
  item/tipo/esperando/ações; card secundário (ofertas encerradas recentes / guias em rascunho).
- **Mobile:** KPI 2 colunas; tabela vira cartões empilhados; alertas empilham.
- **Estados:** carregando (skeleton de KPI + tabela); vazio (“Fila vazia — nada esperando revisão”);
  erro (retry por card); acesso negado (§1.4). **Números com origem/data** (“cliques: contagem local;
  vendas: painel da loja”) como caption.
- **Acessibilidade:** tabelas com `<caption>`/`<th scope>`; ações por linha com `aria-label`
  específico; KPI com rótulo e comparação textual; contraste AA.

### 3.10 `/admin/produtos`, `/admin/produtos/novo`, `/admin/produtos/[id]`

- **Lista:** tabela (título, categoria, variantes, ofertas ativas, estado, atualizado em, ações).
  Busca + filtro por categoria/estado. Botão primário “Novo produto”.
- **Edição/criação:** formulário em seções (Identidade: título, slug, categoria, imagem+alt;
  Recomendação: texto, pontos a conferir; Variantes: repetidor nome/atributos; Publicação: estado).
  Primário “Salvar”; secundário “Cancelar”; destrutivo (arquivar) em confirmação nomeando alvo.
- **Estados:** carregando (skeleton); vazio (lista) com CTA “Cadastrar primeiro produto”; erro de
  validação por campo (`aria-invalid` + mensagem ligada); salvando (botão `aria-busy`); sucesso
  (toast). Imagem com fallback e alt obrigatório.
- **Mobile:** tabela→cartões; formulário 1 coluna; repetidor de variantes empilhado.
- **A11y:** fieldset/legend por seção; labels sempre visíveis; foco no primeiro erro; confirmação de
  descarte ao sair com alterações.

### 3.11 `/admin/ofertas`, `/admin/ofertas/[id]`

- **Lista:** tabela (produto/variante, loja, estado, última verificação, histórico n, ações). Filtro por
  estado (rascunho/ativa/em revisão/encerrada) e loja.
- **Detalhe:** dados da oferta (loja, vendedor, URL afiliada, domínio validado), transições de estado
  (**rascunho→ativa**, **ativa→em revisão**, **reativar/corrigir/encerrar**), registro de observação de
  preço (valor em centavos, moeda, data/hora, fonte, condição), histórico (gráfico + tabela §2.4),
  log de quem alterou e quando.
- **CTA:** “Salvar oferta”; “Publicar” (primário quando rascunho); “Encerrar oferta” destrutivo com
  confirmação nomeando oferta e consequência (“o botão de compra será removido”).
- **Estados:** validação de URL (HTTPS/domínio oficial) inline; erro de domínio bloqueia publicação com
  mensagem clara; salvando/sucesso; carregando; erro retry. Oferta encerrada: campos somente leitura +
  “Reativar” se aplicável.
- **Mobile:** formulário 1 coluna; histórico rolável; confirmações full-screen ou central.
- **A11y:** transições anunciadas; confirmação de encerramento com foco preso e retorno ao gatilho;
  tabela de preços com `<caption>` e cabeçalhos; datas em `<time datetime>`.

### 3.12 `/admin/guias`

- **Lista:** tabela (título, estado, nº de produtos, atualizado em, ações). Primário “Novo guia”.
- **Edição:** título/slug, resumo, conteúdo (editor simples), produtos vinculados (busca + ordenação +
  observação), estado (rascunho/publicado), SEO.
- **Estados:** carregando; vazio (“Nenhum guia ainda”) com CTA; validação por campo; salvando/sucesso;
  erro retry; confirmação de despublicar.
- **Mobile:** 1 coluna; editor com toolbar acessível; lista vira cartões.
- **A11y:** editor com labels; reordenação de produtos por botões “mover para cima/baixo” (não só
  arrastar); headings no conteúdo; contraste AA.

### 3.13 `/admin/revisao`

- **Objetivo:** triagem de sugestões de produto e avisos de oferta encerrada.
- **Layout:** duas filas (tabs): **Sugestões** e **Avisos de oferta**. Tabela/lista com autor, item,
  motivo, tempo de espera, agrupamento de avisos repetidos da mesma oferta (contador), ações
  (aprovar/recusar/reabrir/agrupar).
- **Ações:** aprovar sugestão (vira produto/rascunho), recusar com motivo, abrir oferta relacionada,
  marcar aviso como resolvido. Cada decisão registra autor e horário.
- **Estados:** carregando (skeleton); vazio (“Fila vazia — nada esperando”); erro retry; sucesso (toast
  com desfazer para ações reversíveis); confirmação para ações destrutivas.
- **Mobile:** cartões; ações em menu “⋯” com `aria-label`; tabs roláveis.
- **A11y:** `role="tablist"` correto; contadores com `aria-label`; decisão anunciada; foco gerenciado
  após ação (não perder posição); tabela com cabeçalhos.

---

## 4. Comportamento responsivo — resumo

| Elemento | Desktop | Tablet | Mobile |
| --- | --- | --- | --- |
| Header público | nav inline + busca + Entrar | igual, nav pode encurtar | menu drawer + busca ícone |
| Grade de produtos | 3 colunas | 2 colunas | 1 coluna |
| Página de produto | 2 colunas, aside sticky | 2 colunas sem sticky | 1 coluna + CTA sticky inferior |
| Guia | prosa 720 + sumário aside | prosa + sumário colapsado | 1 coluna, 1 produto/linha |
| Admin | rail 232 + wrap 1280 | rail + 2 col | sem rail (menu) + 1 col |
| Tabelas admin | tabela | tabela com scroll | cartões empilhados |
| KPI | 5 por linha | 3 por linha | 2 por linha |
| Gráfico | largura do card | idem | altura reduzida, tabela obrigatória |

> Alvos de toque ≥44 px no mobile; texto nunca <12 px; nenhuma rolagem horizontal na página (só em
> tabela/gráfico contidos).

---

## 5. Checklist global de acessibilidade (WCAG 2.2 AA)

- [ ] Contraste AA em texto e controles nos dois temas (tokens já validados).
- [ ] **Foco visível** (2 px laranja, offset 2 px) em todos os elementos interativos; nunca remover
      outline sem substituto.
- [ ] Navegação completa por teclado: header, filtros, cards, variante/oferta, histórico, formulários,
      admin. Ordem de tab = ordem visual.
- [ ] Skip link; landmarks (`header/nav/main/footer/aside`); um `h1` por página; headings sem pular.
- [ ] Estados por **ícone + texto + cor**; `role="alert"` para erro, `role="status"`/`aria-live` para
      mudanças (filtros, seleção, envio).
- [ ] Gráfico de histórico com `role="img"`+`aria-label` **e** tabela alternativa “Ver dados”.
- [ ] Formulários com label associado, erros ligados ao campo (`aria-describedby`), foco no 1º erro.
- [ ] Diálogos com focus trap e retorno de foco; ação destrutiva nomeia alvo e consequência.
- [ ] Links externos/afiliado sinalizados (texto/ícone + aviso de nova aba); `rel` correto.
- [ ] `prefers-reduced-motion` respeitado (skeleton, switch, transições).
- [ ] Imagens com `alt` significativo; decorativas com `alt=""`.
- [ ] `lang="pt-BR"`, datas em `<time datetime>` (fuso `America/Sao_Paulo`, BRL).
- [ ] Alvos ≥24 px (AA) e ≥44 px no mobile.

---

## 6. Prioridade de implementação (handoff ao Front-end)

**Começar por catálogo + página de produto** (Fase 2). Ordem sugerida:

1. **Fundação de UI:** tokens importados + bridge, tipografia Geist, tema claro/escuro, shell público
   (header/footer/skip link), componentes base (`.btn`, `.tag`, `.card`, `.empty`, `.sk`, `.field`,
   `.seg`), padrões de estado.
2. **`/produtos` (catálogo):** busca, filtros (`?q=`, `?categoria=`, `?loja=`, `?pagina=`), grade de
   cards, paginação, estados carregando/vazio/sem-resultado/erro, mobile.
3. **`/produtos/[slug]`:** identidade + variante + seletor de oferta + CTA afiliado, depois **histórico
   de preço** com os 4 estados e alternativa textual/tabela.
4. **`/` (home)** reaproveitando card de produto e card de guia.
5. **`/guias` + `/guias/[slug]`.**
6. **Identidade:** `/entrar`; depois `/minha-area` (+favoritos/sugestões).
7. **Moderação:** shell admin + `/admin` dashboard; depois produtos, ofertas, guias, revisão.
8. **`/privacidade`** (estática) e metadados/SEO por rota.

**Definição de pronto (visual) por tela:**
- Layout conforme §3 nos 3 breakpoints; tokens apenas (sem hex).
- 4 estados implementados e distinguíveis (vazio ≠ sem resultado ≠ erro ≠ carregando).
- Teclado + foco visível + leitor de tela nos fluxos principais; contraste AA.
- URLs com parâmetros válidos e compartilháveis; mudanças de seleção refletidas na URL.

**Aberto (depende de produto/infra, não bloqueia UI):** fonte autorizada do histórico, prazo de
“desatualizado”, primeiro conjunto de categorias/lojas, texto final do aviso de privacidade e do
contato.
