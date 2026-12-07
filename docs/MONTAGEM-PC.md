# Página de Montagem de PC

Documento de arquitetura da funcionalidade "Monte seu PC" do Achados do Buteco.
Reaproveita o domínio existente (categorias, produtos, ofertas, preço/veredito);
**não** cria tabelas novas.

## 1. Conceito

Uma página `/montagem` que funciona como um "carrinho de build": o usuário escolhe
**uma peça por slot** (CPU, placa-mãe, memória, GPU, SSD, fonte, gabinete, cooler),
cada slot mostra o **melhor preço de afiliado conferido** (via `projetarOfertas`),
e o **total** é calculado na hora. O estado do build fica na URL
(`/montagem?cpu=…&gpu=…`) para compartilhar.

## 2. Modelo de dados (sem migração)

- **Slot → categoria**: um mapa estático de slugs canônicos (`cpu`, `placa-mae`,
  `memoria`, `placa-de-video`, `ssd`, `fonte`, `gabinete`, `cooler`). Se a
  categoria existir e tiver produtos publicados, o slot habilita; senão aparece
  como "Escolher" (vazio).
- **Opções do slot**: produtos publicados daquela categoria, com o card já
  existente (`ProdutoCard`: melhor oferta, preço, loja, cupom, veredito/selo).
- **Total**: soma de `melhorOferta.precoAtualCentavos` das peças escolhidas.

## 3. Módulo `src/modules/montagem`

| Arquivo | Responsabilidade |
|---|---|
| `slots.ts` | `SLOTS`: lista `{chave, rotulo, categoriaSlug, obrigatorio, ordem, atributosChave?}`. |
| `index.ts` | `montarMontagem(selecao: Record<chave, productId>)`: resolve categorias, busca cards por categoria (reusa catálogo), monta `{slots, selecionados, totalCentavos, faltando}`. |
| `compatibilidade.ts` (fase 2) | Regras simples a partir de `specs` (socket, tipo de memória, potência). |

Dependências existentes:
- `catalogo`: exportar um helper `projetarCardsPorCategorias(slugs)` (reusa
  `consultaProduto` + `montarCards`) — hoje `montarCards` é privado.
- `precos/vitrine`: já fornece preço atual, cupom, veredito e `urlSaida`.

O módulo é **somente leitura** (sem Server Actions de escrita). Não altera
preço, oferta nem catálogo.

## 4. Rota e UI

- `src/app/(publico)/montagem/page.tsx` (server): lê `searchParams`, chama
  `montarMontagem`, renderiza o board (client) + painel lateral.
- `src/components/montagem/board.tsx` (client): grade de slots com seletor;
  ao escolher, atualiza a URL (`router.replace`) preservando os demais.
- `src/components/montagem/resumo.tsx` (server): peças, total, "Abrir todas as
  ofertas" (usa `BotaoExterno` para `/api/ofertas/{id}/saida`), "Copiar link".
- `src/components/montagem/dicas.tsx` (server): painel "Dicas & configurações"
  (compatibilidade, XMP/EXPO/dual channel/airflow, por objetivo, alerta de
  gargalo simples).
- Link **Montagem** no `cabecalho-publico` (desktop e drawer).

Layout: montagem à esquerda (2 colunas de slots), painel à direita (resumo +
dicas), fixo ao rolar; responsivo vira coluna única.

## 5. Conteúdo

- Adicionar ao `seed-demo` as categorias de montagem (idempotente, `onConflictDoNothing`).
- Produtos/links de afiliado entram pelo admin (importação manual), como a
  luminária. Sem produtos, os slots só mostram "Escolher" — nada quebra.

## 6. Regras e segurança

- Público, sem login. Nenhum dado privado exposto.
- Links de saída via `/api/ofertas/{id}/saida` (mesmo fluxo afiliado, `nofollow sponsored`).
- Sem dados sensíveis na URL (só IDs públicos de produto; validar com Zod/UUID e ignorar inválidos).
- Não inclui lojas sem link de afiliado configurado (o card já resolve isso).

## 7. Critérios de aceite

- `/montagem` renderiza os 8 slots; escolher peça atualiza preço/loja e o total.
- Total = soma dos melhores preços das peças escolhidas; "faltando" lista slots vazios.
- "Abrir todas as ofertas" abre apenas ofertas com link afiliado válido.
- URL reflete a seleção e é compartilhável; seleção inválida é ignorada.
- Painel lateral de dicas presente e responsivo.
- typecheck/lint/test/build verdes; sem regressão nas páginas existentes.
