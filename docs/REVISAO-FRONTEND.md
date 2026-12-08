# Revisão de Front-end — Achados do Buteco

Pente fino de front-end sobre `src/app/(publico)`, `src/app/admin`, `src/components`
e `src/lib/formato.ts`. **Somente front-end**: nenhum arquivo de backend/dados/auth
foi alterado. Itens corrigidos e itens apenas registrados (com `arquivo:linha`).

Baseline dos checks ao final: `typecheck` ✅, `lint` ✅ (0 warnings), `test` ✅
(114 passed / 12 skipped), `build` ✅. Não foi feito commit nem rebuild de Docker.

---

## 1. `<img>` / `next/image`

**Corrigido** — `src/components/cabecalho-publico.tsx:33` (avatar do Discord).
O `<img>` não tinha `eslint-disable` e disparava o único warning do projeto
(`@next/next/no-img-element`). **Decisão: manter `<img>` nativo, justificado no
código** (`:33-36`):
- O avatar vem de CDN do Discord com URL por usuário; `next/image` exigiria
  `remotePatterns` frágeis e não cobre bem o `referrerPolicy="no-referrer"` +
  fallback local (iniciais) em `onError`.
- É o mesmo padrão dos demais `<img>` de imagem de produto
  (`cartao-produto.tsx:44`, `produtos/[slug]/page.tsx:297`,
  `admin/oferta-form.tsx:279`, `montagem/board.tsx`), todos já justificados e
  cobertos pela CSP `img-src 'self' data: https:`.

Demais `<img>` já tinham `eslint-disable` coerente. Com isso o **lint ficou 100%
limpo (0 warnings)**.

---

## 2. Client/server, hooks, hydration

Auditoria: todas as 24 marcações `"use client"` estão corretas; **nenhum** arquivo
usa hooks (`useState/useEffect/useRef/useTransition/usePathname/useRouter/useId/
useContext`) sem `"use client"`. Não há `"use client"` supérfluo (componentes
puramente apresentacionais como `cartao-produto`, `cartao-guia`, `ui`, `icones`,
`historico-preco` permanecem server).

- **Corrigido** — `src/components/cabecalho-publico.tsx`: `botaoRef` (useRef) era
  criado e nunca lido (código morto). Removido o ref e o import `useRef`.
- **Corrigido** — `src/components/busca-global.tsx:111`: `temResultados` recalculava
  a mesma soma de `total` (duplicação). Trocado por `total > 0`.
- **Registrado** — `src/components/busca-global.tsx:67-101`: debounce de 300ms com
  `AbortController` está correto; sem risco de corrida (aborta no cleanup).
- **Registrado** — `src/components/filtros-produtos.tsx:52-63`: efeito de debounce
  do campo `q` usa `// eslint-disable-next-line react-hooks/exhaustive-deps` de
  forma intencional e segura (o timer reexecuta só a partir de `q`); mantido.
- **Registrado** — `src/components/alertas-lista.tsx:235-237`: `useEffect(() =>
  carregar(1), [])` intencional (carga inicial única); `carregar` não é memoizado,
  mas a montagem é única por página. Sem bug observável; mantido.

Hydration: o tema é aplicado por script inline antes da hidratação
(`app/layout.tsx` + `scriptTema`), com `suppressHydrationWarning` no `<html>` —
padrão correto. Nenhum uso de `Date`/`Math.random` em render de client que cause
mismatch (os cálculos de admin como `esperando()` em `admin/page.tsx` são server).

---

## 3. Acessibilidade (labels, aria, alt, foco, teclado)

**Corrigido**
- `src/components/dialogo.tsx:43`: `<dialog>` só tinha `aria-labelledby`; a
  descrição não era associada. Adicionado `aria-describedby` apontando para o texto
  (`id` gerado por `useId`).
- `src/components/admin/oferta-acoes.tsx:327`: `<label>Condição</label>` sem
  `htmlFor`/`id` (campo readOnly). Associados `htmlFor="preco-condicao"` e
  `id="preco-condicao"`.
- `src/app/(publico)/(home)/page.tsx:74`: `<div aria-label="Categorias">` sem role —
  `aria-label` em `div` genérica é ignorado por leitores de tela. Adicionado
  `role="group"`.
- `src/components/filtros-produtos.tsx:184`: idem para os "Filtros aplicados".
  Adicionado `role="group"`.
- `src/components/cabecalho-publico.tsx:71-82`: o drawer mobile não fechava com
  Esc. Adicionado listener de `Escape` (fecha o menu), simétrico ao padrão já usado
  na busca global.
- `src/components/busca-global.tsx:44,55-65,113`: ao fechar a busca com Esc, o foco
  não retornava ao gatilho. Adicionado `gatilhoRef` e `focus()` no fechamento por
  Esc (teclado), evitando perda de contexto.
- `src/components/ui.tsx:45-52`: o componente `Botao` não definia `type` — dentro de
  `<form>` isso faz o navegador assumir `submit` (bug clássico). Agora o padrão é
  `type="button"`, sobrescrevível via prop. Nenhum uso dependia de submit implícito
  (verificado).

**Registrado (OK, sem ação)**
- `montagem/board.tsx`: `<select>` tem `<label className="sr-only">` + `htmlFor`,
  `aria-describedby` com `aria-live` por slot; board é `role="group"` rotulado.
- `admin-nav.tsx:33-41`: badge de pendentes com `aria-label`.
- Ícones decorativos usam `aria-hidden` (via `Icone` sem `titulo`), e ícones com
  significado passam `titulo` (ex.: remover filtro).
- Foco visível global em `:focus-visible` (`globals.css`); chips/inputs/selects
  herdam.

---

## 4. Consistência das páginas

- **Corrigido** — `src/components/historico-preco.tsx:128-142`: os seletores de
  período (30/90 dias) usavam `<a href>` causando **recarregamento completo**;
  trocados por `next/link` (`Link`), consistente com o resto do produto (SPA,
  prefetch). `aria-current` preservado.
- **Registrado** — `src/app/admin/ofertas/[id]/page.tsx:85-171`: indentação
  inconsistente do bloco `<section className="form-card">` dentro de
  `<div className="pilha">` (funciona, mas foge do padrão). Cosmético; não alterado
  para não inflar o diff.
- **Registrado** — `src/app/(publico)/minha-area/page.tsx:118-126`: o KPI "Alertas
  de preço" exibe um ícone de relógio no lugar de um número (`.num` com `<Icone>`),
  diferente dos demais KPIs. É placeholder de design (não há contagem no contrato
  `minhaArea()`); trocar exigiria dado de backend — fora do escopo. Mantido e
  documentado.
- Padrão de erro/vazio já consistente entre `/montagem`, `/produtos/[slug]`,
  `/minha-area` e `/admin`: `EstadoErro`/`EstadoAcesso`/`Vazio` com ação de retry.

---

## 5. Código morto / duplicado

- **Corrigido** — `src/app/(publico)/produtos/[slug]/page.tsx:519`: linha morta
  `{historico ? null : null}` removida.
- **Corrigido** — `src/lib/formato.ts`: export `tituloCurto` não tinha nenhum uso
  (verificado em `src/` e `tests/`). Removido.
- **Corrigido** — `src/components/ui.tsx`: componente `Segmentado` exportado e sem
  uso. Removido (junto do `Link` que só ele usava).
- **Corrigido** — helpers de moeda duplicados em `alerta-preco.tsx` e
  `alertas-lista.tsx` (`centavosDe`, `textoDeCentavos`). Extraídos para
  `src/lib/formato.ts:77-89` como `centavosDeTexto` / `textoDeCentavos` e
  reutilizados nos dois componentes.

---

## 6. Erro / vazio / loading

- **Corrigido** — adicionados `loading.tsx` (skeletons `aria-busy`) para rotas
  dinâmicas que não tinham: 
  - `src/app/(publico)/montagem/loading.tsx`
  - `src/app/(publico)/produtos/[slug]/loading.tsx`
  - `src/app/(publico)/guias/[slug]/loading.tsx`
  Reaproveitam `Esqueleto`/`GradeEsqueleto` e as classes `sk*`, no mesmo padrão de
  `(home)/loading.tsx`, `produtos/(lista)/loading.tsx` e `admin/loading.tsx`.
- **Registrado (OK)** — estados vazios e de erro presentes em todas as páginas
  principais (`/produtos`, `/guias`, `/montagem`, `/minha-area/*`, `/admin/*`),
  com CTA de retry e `role="status"`/`role="alert"` apropriados.

---

## Resumo dos arquivos alterados

| Arquivo | Tipo de correção |
|---|---|
| `src/components/cabecalho-publico.tsx` | `<img>` justificado; remove `botaoRef`; Esc fecha drawer |
| `src/components/busca-global.tsx` | remove soma duplicada; devolve foco ao gatilho no Esc |
| `src/components/dialogo.tsx` | `aria-describedby` da descrição |
| `src/components/admin/oferta-acoes.tsx` | `label`/`input` associados (Condição) |
| `src/components/ui.tsx` | `Botao` com `type="button"`; remove `Segmentado` morto |
| `src/components/historico-preco.tsx` | `<a>` → `next/link` |
| `src/components/alerta-preco.tsx` | reusa helpers de moeda de `formato` |
| `src/components/alertas-lista.tsx` | reusa helpers de moeda de `formato` |
| `src/app/(publico)/(home)/page.tsx` | `role="group"` nos chips |
| `src/components/filtros-produtos.tsx` | `role="group"` nos filtros aplicados |
| `src/app/(publico)/produtos/[slug]/page.tsx` | remove linha morta |
| `src/lib/formato.ts` | remove `tituloCurto`; adiciona `centavosDeTexto`/`textoDeCentavos` |
| `src/app/(publico)/montagem/loading.tsx` | novo skeleton |
| `src/app/(publico)/produtos/[slug]/loading.tsx` | novo skeleton |
| `src/app/(publico)/guias/[slug]/loading.tsx` | novo skeleton |

## Itens registrados sem alteração (decisão consciente)

- `minha-area/page.tsx:118-126`: KPI de alertas com ícone no lugar de número
  (precisa de dado de backend).
- `admin/ofertas/[id]/page.tsx:85-171`: indentação inconsistente (cosmético).
- `filtros-produtos.tsx:62` / `alertas-lista.tsx:235`: efeitos com dep intencional
  (debounce / carga inicial) — mantidos com justificativa.
