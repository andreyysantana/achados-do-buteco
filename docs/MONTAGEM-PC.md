# Página de Montagem de PC

Documento de arquitetura da funcionalidade "Monte seu PC" do Achados do Buteco.
Reaproveita o domínio existente (categorias, produtos, ofertas, preço/veredito);
**não** cria tabelas novas.

## 1. Conceito

Uma página `/montagem` que funciona como um "carrinho de build": o usuário escolhe
**uma peça por slot** (CPU, placa-mãe, memória, GPU, SSD, fonte, gabinete, cooler),
cada slot mostra o **melhor preço de afiliado conferido** (via
`listarCardsPorCategorias` → `montarCards` no catálogo), e o **total** é calculado
na hora. O estado do build fica na URL (`/montagem?cpu=…&gpu=…`) para compartilhar.

## 2. Modelo de dados (sem migração)

- **Slot → categoria**: `SLOTS` em `src/modules/montagem/slots.ts` é um mapa
  estático de slugs canônicos (`cpu`, `placa-mae`, `memoria`, `placa-de-video`,
  `ssd`, `fonte`, `gabinete`, `cooler`). Se a categoria existir e tiver produtos
  publicados, o slot habilita; senão aparece como "Escolher" (vazio). O tipo
  `SlotMontagem` é `{ chave, rotulo, categoriaSlug, obrigatorio, ordem }` — não há
  `atributosChave`.
- **Opções do slot**: produtos publicados daquela categoria, com o card do
  catálogo (`ProdutoCard`: melhor oferta, preço, loja, cupom, veredito/selo).
- **Total**: soma de `melhorOferta.precoAtualCentavos` das peças escolhidas.

## 3. Módulo `src/modules/montagem`

| Arquivo | Responsabilidade |
|---|---|
| `slots.ts` | `SLOTS` e tipos `SlotMontagem`, `ChaveSlot`, `SelecaoMontagem`. Hoje `obrigatorio` só marca o `cooler` como opcional; `faltando` ainda lista todo slot vazio (ver §7). |
| `selecao.ts` | `lerSelecaoMontagem(searchParams)`: valida cada ID como UUID e ignora chaves desconhecidas, vazias ou repetidas (array). |
| `ofertas.ts` | `urlSaidaOferta(card)` (só oferta ativa com `melhorOferta.id`) e `ofertasDisponiveis(selecionados)` (filtra peças com saída válida). |
| `index.ts` | `montarMontagem(selecao, banco)`: busca cards com `listarCardsPorCategorias(SLOTS.map(s => s.categoriaSlug))`, agrupa por slug de categoria, resolve escolhido por slot e devolve `{ slots, selecionados, totalCentavos, faltando }`. Reexporta `SLOTS`, `lerSelecaoMontagem`, `ofertasDisponiveis` e `urlSaidaOferta`. |

Dependência existente no catálogo: `listarCardsPorCategorias(slugs, banco)` em
`src/modules/catalogo/index.ts` reusa `consultaProduto` + `montarCards` (privado).

O módulo é **somente leitura** (sem Server Actions de escrita). Não altera preço,
oferta nem catálogo.

## 4. Rota e UI

- `src/app/(publico)/montagem/page.tsx` (server): lê `searchParams`, chama
  `lerSelecaoMontagem` e `montarMontagem` (via `tentar`), renderiza board + painel.
- `src/components/montagem/board.tsx` (client): grade de slots com `<select>`;
  ao escolher, atualiza a URL com `router.replace` preservando os demais. O botão
  "Ver oferta" usa um `<a>` nativo com `href` de `urlSaidaOferta` (`nofollow
  sponsored noopener`, nova aba) — não usa `BotaoExterno`.
- `src/components/montagem/resumo.tsx` (server): peças, total, faltando e ações.
- `src/components/montagem/acoes.tsx` (client): `AbrirOfertas` (usa `Botao` com
  `window.open` para cada `urlSaidaOferta`) e `CopiarLink` (copia a URL atual).
- `src/components/montagem/dicas.tsx` (server): painel "Dicas & configurações"
  (compatibilidade, XMP/EXPO/dual channel/airflow, por objetivo).
- `src/app/(publico)/montagem/loading.tsx`: skeleton da rota.
- Link **Montagem** no `cabecalho-publico` (desktop e drawer).

`BotaoExterno` (`src/components/ui.tsx`) existe, mas é um link estilizado usado
em outros pontos (ex.: convite do Discord); a montagem não o utiliza.

Layout: montagem à esquerda (grade de slots), painel à direita (resumo + dicas),
responsivo vira coluna única.

## 5. Conteúdo

- O `seed-demo` (`src/db/seed-demo.ts`) cria as categorias de montagem e uma loja
  "Loja Demo Montagem" com peças de demonstração para os 8 slots (idempotente).
- Produtos/links de afiliado reais entram pelo admin (importação manual ou
  `/admin/importar`). Sem produtos, os slots só mostram "Escolher" — nada quebra.

## 6. Regras e segurança

- Público, sem login. Nenhum dado privado exposto.
- Links de saída via `/api/ofertas/{id}/saida` (mesmo fluxo afiliado, `nofollow sponsored`).
- Sem dados sensíveis na URL (só IDs públicos de produto; validar com UUID e ignorar inválidos).
- Não inclui lojas sem link de afiliado configurado (o card já resolve isso).

## 7. Divergências conhecidas

- `obrigatorio` (`cooler: false`) ainda não é lido: `montarMontagem` coloca **todo**
  slot vazio em `faltando`, então o resumo só mostra "Todas as peças foram
  escolhidas" se o cooler (opcional) também for escolhido. Ver `REVISAO-TECNICA.md`
  (M3) para a correção sugerida.

## 8. Critérios de aceite

- `/montagem` renderiza os 8 slots; escolher peça atualiza preço/loja e o total.
- Total = soma dos melhores preços das peças escolhidas; "faltando" lista slots vazios.
- "Abrir todas as ofertas" abre apenas ofertas com link afiliado válido.
- URL reflete a seleção e é compartilhável; seleção inválida é ignorada.
- Painel lateral de dicas presente e responsivo.
- typecheck/lint/test/build verdes; sem regressão nas páginas existentes.
