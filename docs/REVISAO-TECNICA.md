# Revisão Técnica — Achados do Buteco

Pente fino técnico sobre `src/`, `tests/` e `docs/`. Revisão somente leitura: nenhum
arquivo de código foi alterado. Baselines executados no commit `1a95392`.

## Baseline de verificação

| Check | Resultado |
|---|---|
| `pnpm typecheck` | ✅ limpo |
| `pnpm lint` | ✅ 0 erros (1 warning pré-existente: `<img>` em `src/components/cabecalho-publico.tsx:33`) |
| `pnpm test` | ✅ 114 passam / 12 pulados (9 de 30 arquivos são `describe.skipIf`) |
| `pnpm build` | ✅ 22 rotas compiladas |

> Observação de ambiente: o terminal/host usa Node v26; o projeto declara `engines`
> `>=22 <25` e a imagem Docker usa `node:22-alpine`. O aviso de engine do pnpm é
> esperado e não afeta os checks. `Map.groupBy` (usado em catálogo/montagem) exige
> runtime ES2024 — atendido pelo Node 22 da imagem, mas é um acoplamento de runtime
> a registrar.

---

## Achados por severidade

### ALTA

#### A1 — CI nunca executa 5 suítes de integração (cobertura silenciosa)
E as que dependem de `IMPORTACAO_TEST_DATABASE_URL` são puladas mesmo havendo Postgres.
- `tests/catalogo.vitrine.integration.test.ts:5`
- `tests/importacao.comando.integration.test.ts:10`
- `tests/moderacao.editorial.integration.test.ts:8`
- `tests/precos.coleta.integration.test.ts:16`
- `tests/seguranca.fase5.integration.test.ts:5`
- O step de teste em `.github/workflows/ci.yml:62-65` define só `DEMO_SEED_ENABLED=true`,
  não define `IMPORTACAO_TEST_DATABASE_URL`. Logo `describe.skipIf(!dsn)` mantém essas
  5 suítes em `skip` no CI, apesar do service `postgres` disponível.
- **Recomendação:** definir `IMPORTACAO_TEST_DATABASE_URL: ${{ env.DATABASE_URL }}` no
  step `Test` (ou derivar `dsn = DATABASE_URL` como fallback nos testes). Sem isso o
  "verde" do CI dá falsa segurança sobre catálogo, importação, preços e segurança Fase 5.

#### A2 — Deriva de contrato: `estadoOferta` público mudou e a doc ainda promete 4 estados
- Código agora só emite dois estados: `src/modules/catalogo/publico.ts:3`
  (`"ativa" | "sem_ofertas"`) aplicado em `src/modules/catalogo/index.ts:44`.
- `docs/FASE-4-BACKEND.md:4` ainda instrui consumidores a distinguir
  `ativa`, `em_revisao`, `encerrada` e `sem_ofertas`.
- Risco: qualquer Front/terceiro que programe contra a doc tratará estados que não
  existem mais (e vice-versa), gerando ramos mortos ou UX incorreta.
- **Recomendação:** atualizar `FASE-4-BACKEND.md` para `ativa | sem_ofertas` e explicar
  que `encerrada` continua apenas como **selo** (`selo`), não como `estadoOferta`.

#### A3 — `definirFavorito` sem rate limit (única mutação de membro sem limite)
- `src/modules/membros/actions.ts:57-70`: chama `validarOrigemMutacao` e `exigirMembro`,
  mas não chama `limitar.*`. As demais mutações têm limite:
  `criarAlertaPreco` (`:24`), `mutarAlerta` (`:34`), `sugerirProduto` (`:76`),
  `avisarOfertaEncerrada` (`:87`).
- Risco: escrita em `favorites` pode ser martelada (abuso de DB / spam de toggle).
- **Recomendação:** criar `limitar.favoritar` (ex.: 60/min) e chamar após resolver `usuario`.

### MÉDIA

#### M1 — Caminho de leitura de montagem não usa `leitura()` nem transação repeatable-read
- `src/modules/catalogo/index.ts:55-62` (`listarCardsPorCategorias`): usa `noStore()` e
  consulta direto, sem `leitura(() => db.transaction(...))`.
- `src/modules/montagem/index.ts:29` chama esse helper e monta o resultado fora de
  transação, ao contrário de `home`/`listarProdutos`/`obterProduto` (`index.ts:66,83,99`)
  que isolam em leitura `repeatable read` e normalizam erro via `leitura`.
- Risco: leitura não-atômica entre categorias+ofertas numa mesma página e erros de DB
  não passam pelo `erroContrato` no módulo (só na página, via `tentar`).
- **Recomendação:** envolver em `leitura(() => db.transaction(..., {accessMode:"read only", isolationLevel:"repeatable read"}))`,
  passando o `tx` para `listarCardsPorCategorias`.

#### M2 — Doc de schema diverge do schema real (`stores`)
- `docs/CONTRATOS.md:101` descreve `stores`: `slug, active, allowed_hosts (lista exata)`.
- Schema real (`src/db/schema.ts:243-259`): `identifier`, `is_active`, e
  `url_rules` JSONB (`{ allowedHosts }`). Não existe coluna `slug`/`allowed_hosts`/`active`.
- Risco: a doc é referência normativa para novas migrações/implementações; induz erro.
- **Recomendação:** alinhar a tabela de `CONTRATOS.md` ao físico
  (`identifier`, `is_active`, `url_rules`, `price_policy`).

#### M3 — `obrigatorio` existe no modelo de slots mas é código morto; `faltando` ignora obrigatoriedade
- `src/modules/montagem/slots.ts:5,17`: `obrigatorio` definido (`cooler: false`).
- `src/modules/montagem/index.ts:50-57`: `faltando` empurra **todo** slot vazio,
  inclusive o opcional `cooler`; `obrigatorio` nunca é lido em nenhum lugar.
- Efeito: `src/components/montagem/resumo.tsx:64-70` só mostra "Todas as peças foram
  escolhidas" se o `cooler` (opcional) também for escolhido; senão exibe os 1–2
  slots opcionais como "Faltando".
- **Recomendação:** separar `faltando` (obrigatórios) de `opcionais` na projeção, ou
  remover `obrigatorio` se a regra for "tudo obrigatório". Não deixar campo morto.

#### M4 — Duplicação do helper `primeiro()` em 10 páginas
- `src/app/(publico)/produtos/(lista)/page.tsx:19`,
  `src/app/(publico)/guias/(lista)/page.tsx:8`,
  `src/app/(publico)/produtos/[slug]/page.tsx:35`,
  `src/app/(publico)/entrar/page.tsx:12`,
  `src/app/(publico)/minha-area/favoritos/page.tsx:18`,
  `src/app/(publico)/minha-area/sugestoes/page.tsx:21`,
  `src/app/admin/produtos/page.tsx:19`, `src/app/admin/ofertas/page.tsx:19`,
  `src/app/admin/guias/page.tsx:20`, `src/app/admin/revisao/page.tsx:20`.
- **Recomendação:** extrair para `src/lib/params.ts` (ex.: `primeiroParam`) e reusar.

#### M5 — Dois wrappers de resultado com shapes diferentes
- `src/lib/acesso.ts:11,13`: `Resultado<T>` com `{ ok:false, status, code, tipo, fields? }`
  (usado em páginas: `tipo` mapeia para `EstadoAcesso`).
- `src/modules/contratos/index.ts:33,34`: `ResultadoAction<T>` com `{ ok:false, error:{code,status,fields?} }`
  (usado em Server Actions).
- Duas formas para o mesmo conceito; `tentar` deriva `tipo` por faixa de status.
- **Recomendação:** documentar a fronteira (página vs action) num único ponto ou fazer
  um adaptar o outro, evitando regras de `tipo` duplicadas.

#### M6 — Estilo de import inconsistente nas rotas de API
- Relativo `../../../`: `src/app/api/busca/route.ts:1-4`,
  `src/app/api/ofertas/[id]/saida/route.ts:2-6`,
  `src/app/api/auth/[...all]/route.ts:2-5`.
- Alias `@/`: `src/app/api/mercadolivre/lookup/route.ts:1-5`,
  `src/app/api/mercadolivre/callback/route.ts:1-6`.
- Módulos internos usam sempre relativo (`../../db`). Padrão não uniforme dificulta refactor.
- **Recomendação:** padronizar (`@/` em `app/`, relativo em `modules/` é uma escolha
  válida — só precisa ser consistente e documentada).

#### M7 — Deriva de doc em `MONTAGEM-PC.md`
- `docs/MONTAGEM-PC.md:34` fala em `projetarCardsPorCategorias`; o helper real é
  `listarCardsPorCategorias` (`src/modules/catalogo/index.ts:55`).
- `docs/MONTAGEM-PC.md:48` diz que o resumo usa `BotaoExterno`; o board usa `<a>` cru
  (`src/components/montagem/board.tsx:130`).
- `docs/MONTAGEM-PC.md:29` lista `atributosChave?` no tipo dos slots; o tipo não o tem
  (`src/modules/montagem/slots.ts:1-7`).
- **Recomendação:** sincronizar a doc com a implementação entregue.

#### M8 — `SeloOferta` tem membro morto `em_promocao`
- `src/modules/catalogo/index.ts:22` declara `"em_promocao"`, mas o cálculo em `:47`
  só produz `menor_preco` ou `encerrada`. É reservado por design (documentado em
  `FASE-4-BACKEND.md:4`), mas hoje é união morta; mantê-lo exige comentário no tipo.
- **Recomendação:** comentar explicitamente no tipo (reservado) ou remover até existir.

#### M9 — `docs/ARQUITETURA.md` referencia módulos que não existem como diretório
- `docs/ARQUITETURA.md:23` (`medicao`) e `:24` (`operacao`) não têm pasta em
  `src/modules/` (contadores vivem em `ofertas`; operação vive em `scripts/` + `/api/saude`).
- **Recomendação:** ajustar a tabela de responsabilidades para refletir a topologia real.

### BAIXA

#### B1 — `estadoRotulo`/`rotuloEstadoOferta` aceitam `string` e têm ramo de fallback redundante
- `src/components/cartao-produto.tsx:13-19`: como `estadoOferta` agora é
  `"ativa" | "sem_ofertas"`, o cast `estado as keyof typeof estadoRotulo` e o `?? estado`
  são desnecessários; tipar com `EstadoOfertaPublico` elimina o fallback.

#### B2 — Falta `loading.tsx` para `/montagem` (inconsistência com rotas irmãs)
- Existem em `(home)`, `produtos/(lista)`, `guias/(lista)`, `minha-area`; não em
  `src/app/(publico)/montagem/`. A página é dinâmica e consulta o banco; sem skeleton
  a navegação fica em branco durante a leitura.

#### B3 — Sem teste unitário direto para `seguranca/corpo-http.ts` e `moderacao/validacao.ts`
- `lerCorpoLimitado` (proteção anti-DoS de leitura de corpo) e validações editoriais de
  revisão não têm teste dedicado; são acionados só por caminhos de integração (que, ver A1,
  estão pulados no CI).
- **Recomendação:** testes unitários de borda (content-length grande, stream acima do
  limite, `null` body) e de `conferirIdentidade`/estados editoriais.

#### B4 — `z.object` (não-strict) em parse de fonte externa é aceitável, mas convém nota
- `src/modules/identidade/index.ts:36,56`, `src/modules/mercadolivre/cliente-api.ts`,
  `src/modules/ia/cliente.ts`, configs de env: usam `z.object`. Para entradas **do
  usuário** o padrão do projeto é `z.strictObject` (43 usos), o que está correto.
  Aqui o não-strict é intencional (payloads de terceiros). **Sem ação** — apenas manter
  a distinção documentada para não ser "corrigido" por engano.

#### B5 — Asserções non-null em `historico-preco.tsx`
- `src/components/historico-preco.tsx:111,280`: `pontos.at(-1)!`. Hoje é guardado por
  `pontos.length`, mas é frágil a refactor de render condicional.
- **Recomendação:** extrair `const ultimo = pontos.at(-1)` com narrowing antes de usar.

#### B6 — Enum PT-BR de rotas × campos EN no banco (nomenclatura bicamada)
- Padrão consistente: DB/colunas em inglês, domínio/contratos em PT-BR
  (ex.: `estadoBanco` em `src/modules/ofertas/regras.ts:8`). Funciona, mas a conversão
  aparece em vários pontos (`estadosOferta`, `estadoBanco`, `estadoOferta`, `editorialPublico`).
  **Sem ação urgente** — registrar como fonte de duplicação futura; centralizar se crescer.

---

## Resumo executivo — 10 achados mais importantes

1. **A1** CI pula 5 suítes de integração (falta `IMPORTACAO_TEST_DATABASE_URL` em `.github/workflows/ci.yml:62-65`) → cobertura falsa.
2. **A2** Doc `FASE-4-BACKEND.md:4` promete 4 `estadoOferta`; código só emite 2 (`catalogo/publico.ts:3`).
3. **A3** `definirFavorito` (`membros/actions.ts:57`) é a única mutação de membro sem rate limit.
4. **M1** Leitura de `/montagem` não usa `leitura()`/transação repeatable-read como o resto do catálogo (`catalogo/index.ts:55`, `montagem/index.ts:29`).
5. **M2** `docs/CONTRATOS.md:101` descreve `stores` com colunas que não existem (`slug/active/allowed_hosts` vs `identifier/is_active/url_rules`).
6. **M3** `obrigatorio` de slots é campo morto; `faltando` inclui o `cooler` opcional (`montagem/index.ts:50-57`).
7. **M4** `primeiro()` duplicado em 10 páginas — extrair para `lib/`.
8. **M5** Dois wrappers de resultado (`tentar` em `lib/acesso.ts` vs `resultado` em `contratos/index.ts`) com shapes diferentes.
9. **M6** Imports de API inconsistentes (relativo vs `@/`) entre rotas.
10. **M7** `MONTAGEM-PC.md` desatualizado (nome do helper, `BotaoExterno`, `atributosChave?`).

> Itens de baixa severidade (B1–B6) são melhorias de manutenção; nenhum bloqueia a release.

---

## Pontos fortes observados

- Camadas bem definidas: `contratos` (erros/validadores), `comandos` (escrita transacional),
  `projecao`/`publico` (saída pública), `index` (barrel) — padrão consistente na maioria dos módulos.
- Server Actions aplicam, de forma uniforme, `validarOrigemMutacao` + guarda
  (`exigirMembro`/`exigirModerador`) + `validar` (Zod `strictObject`) + `resultado`.
- Rotas HTTP usam `erroContrato` + `cabecalhosErroHttp` + rate limit e não vazam detalhes.
- Boa normalização de erros de DB (`erroContrato`) e mediação de self-service
  (sessão, TTL de guilda, cache de confirmação).
- Suíte de testes ampla (30 arquivos), com integração de PostgreSQL descartável — quando executada (ver A1).
