# Fase 4 — contratos de integração

- **Busca:** `GET /api/busca?q=...&tipo=produto|categoria|guia`; `tipo` é opcional.
  `ConsultaBusca`, `ItemBusca` e `ResultadoBusca` ficam em `@/modules/busca/contrato`.
  O JSON de sucesso é `{produtos, categorias, guias}`. Com `tipo`, os outros grupos
  respondem `[]`; a interface pode substituir só esse grupo. Em erro,
  `{error:{code,status,fields?}}`; `429` inclui `Retry-After`.
- **Cards:** `ProdutoCard` de `@/modules/catalogo`, em `home().produtosRecentes` e
  `listarProdutos().itens`. `melhorOferta` é anulável; seu `precoAtualCentavos`
  também pode ser nulo se houver oferta comprável sem preço comparável. `estadoOferta`
  é **somente** `"ativa" | "sem_ofertas"`: estados editoriais internos
  (`em_revisao`, `encerrada`) são neutralizados no payload público
  (`src/modules/catalogo/publico.ts`). O selo "Oferta encerrada" continua como
  `selo` (`SeloOferta`), não como `estadoOferta`. `selo` pode ser nulo e o valor
  `em_promocao` está **reservado** — o modelo não tem evidência de promoção vigente,
  e cupom ou oferta ativa não comprovam desconto. Use o `url` do card para preservar
  a variante selecionada.
- **Detalhe:** `DetalheProduto` de `@/modules/catalogo`; `produto` contém os campos
  editoriais. Cada `OfertaVitrine` (`@/modules/precos/vitrine`) contém
  `precoAtualCentavos`, `condicao`, `observadoEm`, `availability`, `couponCode`,
  `couponNote`, `couponExpiresAt`, `installments`, `veredito` (período solicitado) e
  `vereditos[30|90]`. Datas são ISO UTC ou `null`. Exiba parcelas verificadas à parte;
  cupom não altera o preço comparado. `selecao.melhorOfertaId` indica a oferta de
  compra na variante; `selecao.ofertaId` identifica a série de histórico, que pode ser
  escolhida explicitamente.
- **Alertas:** importe as cinco actions de `@/modules/membros/actions` e, com
  `import type`, `NovoAlertaPreco`, `EditarAlertaPreco`, `IdAlertaPreco`,
  `AlertaPreco` e `ListaAlertasPreco` de `@/modules/membros`. Criação recebe
  `{varianteId, alvoCentavos}`; edição, `{alertaId, alvoCentavos}`; cancelamento e
  leitura, `{alertaId}`; listagem, `{pagina?}`. Todas usam
  `{ok:true,data}` / `{ok:false,error}` e exigem sessão de membro e origem válida.
  Limite por conta: 15 mutações/minuto e 60 listagens/minuto, em contadores separados.

Para testar sem serviços externos: `pnpm test tests/busca.route.test.ts tests/alertas.actions.test.ts`. A integração usa `IMPORTACAO_TEST_DATABASE_URL` apontando para um PostgreSQL descartável já migrado: `pnpm test tests/catalogo.vitrine.integration.test.ts`. Ao rodar a suíte inteira sobre um único banco de testes, use `pnpm test --no-file-parallelism` para evitar concorrência entre as fixtures e a rotina de coleta testada.
