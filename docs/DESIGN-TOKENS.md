# Achados do Buteco — Tokens de design

Fonte de verdade: **PR #49 do Roboteco** (`design/tokens/tokens.css`, `design/tokens/gen.py`,
`design/example/panel.css`, `design/README.md`, branch `design/system-and-dashboard`).
Os tokens abaixo são cópia fiel dos valores do PR. O Front-end **importa o `tokens.css` do PR** (ou
copia o arquivo para `src/styles/tokens.css`) e nunca escreve cor hexadecimal solta — hex quebra o
tema claro/escuro.

Documento irmão: [`DESIGN.md`](./DESIGN.md) (especificação por tela).

---

## 0. Contrato com o Front-end

1. Importar `tokens.css` uma vez, no `layout.tsx` raiz (ou no CSS global, via `@import`).
2. Amarrar a variante curta do painel (`--bg`, `--surface`, `--text-2`, `--accent`…) ao token
   canônico com o bloco “bridge” (seção 2.1). Assim o mesmo CSS serve catálogo + admin.
3. Trocar de tema com `data-theme="dark" | "light"` no `<html>`. Sem atributo, segue o sistema
   (`prefers-color-scheme`). **Escuro é o padrão** quando o SO não informa preferência.
4. Nunca usar hex, `rgb()` literal, sombra “na mão” ou fonte fora da escala.
5. Toda cor de estado vem acompanhada de ícone **e** texto (nunca só cor).

---

## 1. Cores

Família neutra **zinc** (superfícies, bordas, texto) + **laranja** como assinatura pontual. Estados
têm variante `*-subtle` (fundo) e sólida (ícone/texto). Todos os pares texto/fundo abaixo passam em
WCAG 2.2 AA no uso previsto.

### 1.1 Superfícies e bordas

| Token | Dark | Light | Uso no catálogo |
| --- | --- | --- | --- |
| `--bg-base` | `#09090B` | `#FAFAFA` | Fundo da página (público e admin) |
| `--bg-surface` | `#111113` | `#FFFFFF` | Cards, tabelas, cabeçalho de produto, painéis |
| `--bg-raised` | `#18181B` | `#F4F4F5` | Item de nav ativo, tag neutra, tile de ícone, toggle ligado |
| `--bg-hover` | `#1F1F23` | `#EFEFF1` | Hover de linha, item de menu, autocomplete |
| `--bg-inset` | `#0C0C0E` | `#F4F4F5` | Poço de gráfico, input de busca afundado, código |
| `--border-default` | `#232327` | `#E4E4E7` | Borda de card, divisor de tabela, divisor de seção |
| `--border-strong` | `#34343A` | `#D4D4D8` | Borda de botão secundário, input, controle segmentado |

### 1.2 Texto

| Token | Dark | Light | Uso |
| --- | --- | --- | --- |
| `--text-default` | `#FAFAFA` | `#09090B` | Títulos, corpo principal, preço, valores de KPI |
| `--text-muted` | `#A1A1AA` | `#52525B` | Subtítulos, descrições, rótulos de tabela, legendas |
| `--text-subtle` | `#8B8B94` | `#6B6B74` | Metadados, datas, contagens, eixos de gráfico, placeholders |

### 1.3 Ação (botões neutros)

| Token | Dark | Light | Uso |
| --- | --- | --- | --- |
| `--action-primary` | `#FAFAFA` | `#18181B` | Fundo do botão primário (neutro, nunca laranja) |
| `--action-primary-hover` | `#E4E4E7` | `#27272A` | Hover/focus do primário |
| `--action-on-primary` | `#09090B` | `#FAFAFA` | Texto/ícone sobre o primário |

### 1.4 Marca (laranja pontual)

| Token | Dark | Light | Uso permitido |
| --- | --- | --- | --- |
| `--brand-orange` | `#FE8B01` | `#FE8B01` | Logo, marca, realce de série em gráfico (`chart-highlight` herda) |
| `--brand-orange-text` | `#FF9A1F` | `#C2410C` | Texto laranja legível (link “afiliado”, delta, destaque de guia) |
| `--brand-orange-subtle` | `#2A1A08` | `#FFF4E6` | Fundo de selo “Guia em destaque”, badge afiliado, destaque suave |

> Laranja **só** em: logo, ícone do item de navegação ativo, anel de foco, a única série contada no
> gráfico, e texto pontual (`brand-orange-text`). O botão primário é neutro.

### 1.5 Foco

| Token | Dark | Light | Uso |
| --- | --- | --- | --- |
| `--focus-ring` | `#FE8B01` | `#E07000` | Anel `:focus-visible` (2 px, offset 2 px) |

### 1.6 Estados

| Token | Dark | Light | Fundo suave | Uso |
| --- | --- | --- | --- | --- |
| `--status-success` | `#4ADE80` | `#15803D` | `--status-success-subtle` (`#0D2417` / `#ECFDF3`) | Oferta ativa, preço confirmado, link verificado |
| `--status-warning` | `#FACC15` | `#854D0E` | `--status-warning-subtle` (`#2A2306` / `#FEFAE8`) | Dados desatualizados, aviso em revisão |
| `--status-danger` | `#F87171` | `#B91C1C` | `--status-danger-subtle` (`#2E1111` / `#FEF2F2`) | Oferta encerrada, erro, falha de link |
| `--status-info` | `#60A5FA` | `#1D4ED8` | `--status-info-subtle` (`#0E1C2F` / `#EFF6FF`) | Informação neutra, “em revisão”, dica |

### 1.7 Gráfico (histórico de preço)

| Token | Dark | Light | Uso |
| --- | --- | --- | --- |
| `--chart-highlight` | `#FE8B01` | `#E07000` | A série de preço destacada |
| `--chart-context` | `#52525B` | `#A1A1AA` | Série secundária / referência (menor preço, média) |
| `--chart-context-soft` | `#2E2E33` | `#E4E4E7` | Área/faixa de contexto |
| `--chart-series-2` | `#60A5FA` | `#2563EB` | Segunda série, se um dia houver comparação |
| `--chart-series-3` | `#2DD4BF` | `#0F766E` | Terceira série, rara |
| `--chart-grid` | `#1C1C20` | `#F0F0F2` | Linhas de grade e trilho de barra |
| `--chart-axis` | `#8B8B94` | `#6B6B74` | Rótulos dos eixos (sempre mono) |

### 1.8 Bridge (nomes curtos do painel → tokens)

Copiar o bloco abaixo no CSS global. Ele preserva os nomes `panel.css` e mantém os dois temas
automáticos.

```css
:root {
  --bg: var(--bg-base);
  --side: var(--bg-base);
  --surface: var(--bg-surface);
  --surface-2: var(--bg-hover);
  --surface-3: var(--bg-raised);
  --text: var(--text-default);
  --text-2: var(--text-muted);
  --text-3: var(--text-subtle);
  --line: var(--border-default);
  --line-2: var(--border-strong);
  --accent: var(--focus-ring);
  --accent-soft: var(--brand-orange-subtle);
  --green: var(--status-success);
  --green-soft: var(--status-success-subtle);
  --amber: var(--status-warning);
  --amber-soft: var(--status-warning-subtle);
  --red: var(--status-danger);
  --red-soft: var(--status-danger-subtle);
  --blue: var(--status-info);
  --blue-soft: var(--status-info-subtle);
  --r: var(--radius-lg);
  --r-md: var(--radius-md);
  --r-sm: var(--radius-sm);
  --sans: var(--font-sans);
  --mono: var(--font-mono);
}
```

Adições do produto (derivadas, nunca novas cores):

```css
:root {
  --price: var(--text-default);            /* valor em R$ */
  --price-old: var(--text-subtle);         /* preço riscado */
  --affiliate: var(--brand-orange-text);   /* rótulo "link de afiliado" */
  --focus-width: 2px;
  --focus-offset: 2px;
}
```

---

## 2. Tipografia

Fontes: **Geist** (texto) e **Geist Mono** (dados técnicos: preço, IDs, datas, eixos, slugs). Carregar
via `next/font` (self-host) com `font-display: swap`; fallback `system-ui` / `ui-monospace`.

```css
--font-sans: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
--font-mono: "Geist Mono", ui-monospace, "SF Mono", Menlo, monospace;
```

| Papel | Tamanho/linha · peso · tracking | Classe pronta | Uso no catálogo |
| --- | --- | --- | --- |
| Display | 26/32 · 600 · -0.6px | `.t-display` | Headline da home, H1 de guia, H1 de produto longo |
| Title | 20/28 · 600 · -0.3px | `.t-title` | Título de seção, H1 de listagem, título de guia |
| Heading | 15/24 · 600 | `.t-heading` | Título de card, cabeçalho de tabela do admin |
| Body | 14/20 · 400 | base | Corpo, inputs, descrição de produto |
| Small | 13/20 · 400 | `.t-small` | Subtítulo de card, texto auxiliar, lista |
| Caption | 12/16 · 400–600 | `.t-caption` | Metadados, datas, badges, eixo, cabeçalho de tabela. **Menor tamanho permitido** |
| Metric | 28/32 · 600 · -0.8px | `.metric .val` | Número de KPI, preço-herói na página de produto |
| Mono | 12/16 · 400 | `.mono` | R$, valores do histórico, datas, “loja:”, slug |

Regras:
- Preços usam **Mono** com `font-variant-numeric: tabular-nums` (`.num`) para alinhar.
- Não usar mono como decoração; só dado técnico.
- Nunca abaixo de 12 px. H1 com `text-wrap: balance` quando for frase.

---

## 3. Espaçamento

Escala em múltiplos de 4 (grid de 4 px):

```css
--space-4: 4px;  --space-8: 8px;  --space-12: 12px; --space-16: 16px;
--space-20: 20px; --space-24: 24px; --space-32: 32px; --space-40: 40px;
--space-48: 48px; --space-64: 64px;
```

| Contexto | Valor |
| --- | --- |
| Gap entre elementos de linha (ícone+texto, botões) | `--space-8` / `--space-12` |
| Padding interno de card | `--space-20` (desktop) / `--space-16` (mobile) |
| Gap entre cards de uma grade | `--space-16` |
| Gap entre seções da página | `--space-24` / `--space-32` |
| Padding lateral do container | `--space-32` (desktop) / `--space-16` (mobile) |
| Respiro de seção (home, guias) | `--space-40` / `--space-48` / `--space-64` |

---

## 4. Raio

```css
--radius-xs: 4px;   /* badge, tag, skeleton, barra de gráfico, segmento */
--radius-sm: 6px;   /* botão, input, item de nav, ícone-tile */
--radius-md: 8px;   /* segmentado, toast, tile maior, imagem de card */
--radius-lg: 12px;  /* card, painel, diálogo, imagem de produto */
--radius-full: 9999px; /* avatar, pill, switch, barras arredondadas */
```

Uso consistente: **card = lg**, **controle = sm**, **selo/tag = xs**, **avatar/switch = full**. Não
inventar raios intermediários.

---

## 5. Sombra e elevação

O PR não define tokens de sombra; usa valores literais só em `toast` e `dialog`. Formalizamos aqui
para o produto (profundidade **discreta** — a borda é a separação principal; sombra só em overlay).

```css
:root {
  --shadow-none: none;
  --shadow-raised: 0 1px 2px rgb(0 0 0 / 0.06);          /* card elevado sutil */
  --shadow-toast: 0 8px 24px rgb(0 0 0 / 0.24);           /* toast (do PR) */
  --shadow-dialog: 0 16px 48px rgb(0 0 0 / 0.32);         /* diálogo (do PR) */
}
```

Regras:
- Cards em repouso usam **borda** (`--border-default`), não sombra.
- Hover pode elevar levemente (`--shadow-raised`) ou trocar fundo para `--bg-hover`.
- Só toast, dropdown/autocomplete e diálogo projetam sombra forte.
- No tema claro, reduzir para metade visual: `--shadow-toast: 0 8px 24px rgb(0 0 0 / 0.12)`,
  `--shadow-dialog: 0 16px 48px rgb(0 0 0 / 0.16)`.

---

## 6. Foco

```css
:focus-visible {
  outline: 2px solid var(--focus-ring);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}
```

- Foco **sempre visível**, nunca `outline: none` sem substituto.
- Inputs: `border-color: var(--focus-ring)` no `:focus-within` + anel.
- Pular link (“Pular para o conteúdo”) no topo, visível só no foco.
- Ordem de tabulação = ordem visual; foco preso no diálogo (focus trap) e devolvido ao gatilho ao
  fechar.

---

## 7. Tokens usados no catálogo (mapa de aplicação)

| Componente | Tokens |
| --- | --- |
| Shell / header / footer | `--bg-base`, `--bg-surface`, `--border-default`, `--text-default`, `--text-muted`, `--focus-ring` |
| Card de produto | `--bg-surface`, `--border-default`, `--radius-lg`, `--text-default`, `--text-muted`, `--text-subtle`, hover `--bg-hover` |
| Botão primário | `--action-primary`, `--action-primary-hover`, `--action-on-primary`, `--radius-sm` |
| Botão secundário | `--bg-surface`, `--border-strong`, `--text-default`, hover `--bg-hover` |
| Botão fantasma / ícone | `--text-muted`, hover `--bg-hover`, `--text-default` |
| Botão destrutivo (admin) | `--status-danger` fundo, `--bg-base` texto |
| Busca / input | `--bg-surface`, `--border-strong`, `--text-default`, `--text-subtle` (placeholder), foco `--focus-ring` |
| Filtro (segmented / chips) | `--bg-surface`, `--border-default`, ativo `--bg-raised` + `--text-default`, `--radius-xs/sm` |
| Selo de estado | `--status-*-subtle` fundo, `--status-*` texto + ícone, `--radius-xs` |
| Faixa “link de afiliado” | `--brand-orange-subtle`, `--brand-orange-text` |
| Preço | `--text-default` (Mono `.num`), preço riscado `--text-subtle` |
| Histórico (gráfico) | `--chart-highlight`, `--chart-context`, `--chart-grid`, `--chart-axis`, `--bg-inset` |
| KPI (admin) | `--bg-surface`, `--border-default`, `--text-default`, delta `--status-success`/`--status-danger` |
| Tabela (admin) | `--bg-surface`, `--border-default`, header `--text-muted`, hover linha `--bg-hover` |
| Navegação lateral (admin) | `--bg-base`, `--bg-raised` (ativo), `--text-muted`, ícone ativo `--brand-orange` |
| Toast | `--bg-raised`, `--border-strong`, `--shadow-toast`, ícone `--status-success` |
| Diálogo | `--bg-surface`, `--border-strong`, `--shadow-dialog`, `--radius-lg` |
| Skeleton | `--bg-raised` (`.sk`), animação de opacidade |
| Estado vazio/erro | `--text-muted`, tile `--bg-raised`, ação neutra |

---

## 8. Contraste e acessibilidade (checagem de token)

- Texto principal, preço e títulos: `text-default` sobre `bg-base`/`bg-surface` — AA/AAA.
- Secundário: `text-muted` sobre superfícies — AA em 14 px; `text-subtle` **só** para metadado ≥12 px.
- `brand-orange-text` foi escolhido por tema justamente para AA sobre a superfície; **não** usar
  `brand-orange` (`#FE8B01`) como cor de texto — ele é para preenchimento/ícone, não para texto.
- Estados: sempre `*-subtle` de fundo + `*` sólido de texto + ícone. Nunca cor sozinha.
- Anel de foco laranja passa contraste contra as duas superfícies; em light usa `#E07000`.
- Controles ≥24 px (AA); recomenda-se alvo de toque ≥44 px no mobile (padding invisível).
- Respeitar `prefers-reduced-motion` (skeleton e switch sem animação; transições desligadas).

---

## 9. Como consumir (checklist Front-end)

- [ ] Copiar `design/tokens/tokens.css` do PR #49 para `src/styles/tokens.css` (ou importar).
- [ ] Adicionar o bloco *bridge* (2.1) e os tokens de produto/sombra (1.8, seção 5).
- [ ] `next/font` Geist + Geist Mono; `font-display: swap`.
- [ ] Tema por `data-theme` no `<html>`; padrão segue o sistema; persistir a escolha.
- [ ] CSS base do `panel.css` portado (`.btn`, `.tag`, `.card`, `.empty`, `.sk`, `.toast`, `.dialog`,
      `.field`, `.seg`, `.switch`, `.tblwrap`, tipografia) como ponto de partida dos componentes.
- [ ] Nenhum hex fora de `tokens.css` (lint `no-hardcoded-colors`).
