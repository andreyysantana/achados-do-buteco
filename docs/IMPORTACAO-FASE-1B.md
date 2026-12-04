# Importação síncrona — Fase 1B

A Server Action `importarPorUrl({ url, lojaId })`, em `src/modules/importacao/actions.ts`, exige a sessão Gerente/Admin existente, origem válida e respeita cinco submissões por minuto por conta e por processo. Em múltiplas réplicas, use limitação compartilhada ou no ingress. A fase não tem tela própria nem worker.

Com `ok: true` e `data.productId` preenchido, a interface futura pode navegar para `/admin/produtos/${productId}`. Se uma requisição concorrente ainda estiver em `running`, a resposta devolve o `jobId` reutilizado e `productId: null`. O produto permanece `draft`; substitua o aviso de recomendação pendente por uma recomendação revisada antes de publicar. A falha da IA fica na auditoria e não impede um rascunho com título e demais fatos extraídos. Paráfrases da IA ficam na proposta privada para revisão, sem projeção automática no produto; no rascunho só entram campos verificáveis.

O ID do rascunho é o ID do job nesta fase. Produto, variante, oferta (quando elegível), candidato e auditoria são gravados na mesma transação. `import_jobs.product_id` e `offer_id` ficam nulos em `needs_review`, como exigido pelo schema. Uma nova submissão recupera um `running` abandonado após o lease de dois minutos, até o máximo de três tentativas; não há retry em background nem aceite automático.

## Configuração do piloto

Com `IMPORTACAO_IA_ENABLED=true`, configure `IA_API_KEY`, `IA_MODELO` e `IMPORTACAO_PERFIS_JSON` no processo servidor. A chave do JSON é o UUID de uma loja ativa; `hosts` cruza com `stores.url_rules.allowedHosts`. `categoriaSlug` deve existir no catálogo. `autorizacaoRef` referencia a autorização documentada para coleta, retenção e compartilhamento da evidência com o provedor. Não use URLs com segredos. Exemplo fictício, em uma linha na variável de ambiente:

```json
{"1cdc2b9f-4ce8-4bb1-8cdf-b3939a134e55":{"hosts":["loja.example"],"removerTracking":["utm_source"],"categoriaSlug":"teclados","autorizacaoRef":"autorizacao-piloto-01","anuncios":[{"urlColeta":"https://loja.example/item?variante=preta","urlAfiliada":"https://loja.example/item?variante=preta&tag=afiliado-ficticio","rotuloAfiliado":"Link afiliado","anuncioRef":"anuncio-1","sku":"TECLADO-P","vendedor":"Loja Oficial"}]}}
```

`anuncios` é opcional. Só se cria oferta quando a URL canônica e o destino final correspondem a uma entrada, o SKU e o vendedor extraídos coincidem e o destino afiliado está na allowlist da loja. O ID e o link afiliado vêm dessa configuração revisada, não da IA ou da URL submetida. Um anúncio que não puder ser confirmado ainda pode gerar o rascunho de produto; a oferta pode ser cadastrada manualmente após conferência. Nenhuma importação gera observação de preço, cupom ou licença.

## Testes sem loja ou provedor reais

- `pnpm test tests/importacao.action.test.ts tests/importacao.coleta.test.ts tests/importacao.extrator.test.ts tests/ia.cliente.test.ts`
- Para integração, use um PostgreSQL descartável com as migrações já aplicadas: configure `IMPORTACAO_TEST_DATABASE_URL` apontando para esse banco e rode `pnpm test tests/importacao.comando.integration.test.ts`. O teste usa uma fixture HTML local e simula coleta e IA; não usa a `DATABASE_URL` do `.env`.
