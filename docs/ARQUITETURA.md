# Arquitetura do Achados do Buteco

**Decisão de fundação:** um aplicativo Next.js App Router, React e TypeScript e um PostgreSQL por instalação. Uma instalação representa uma comunidade Discord. O catálogo local precisa apenas do aplicativo, do banco migrado e dos dados de demonstração; indisponibilidade de OAuth não pode impedir uma consulta pública. Os nomes e regras para integração estão em [Contratos](CONTRATOS.md).

## Caminho de uma requisição

1. Uma página em `src/app` interpreta a URL e chama uma consulta no servidor. O Server Component entrega HTML e apenas os campos públicos necessários à interação. Área pessoal e painel não usam cache compartilhado.
2. Formulários enviam comandos por Server Actions. Cada chamada valida a entrada, resolve sessão e autorização no servidor e delega ao módulo responsável. Route Handlers adaptam protocolos HTTP (OAuth, saúde e saída para a loja). Não há uma segunda API REST entre a página e seu próprio servidor.
3. O módulo aplica as regras e usa Drizzle no servidor para acessar PostgreSQL. Escrita, decisão de revisão e auditoria que compõem um comando compartilham uma transação. Só depois do commit a aplicação invalida leituras públicas afetadas (produto, catálogo, guia e início). Na implantação inicial, preferir leitura dinâmica do estado de compra.
4. Componentes client cuidam de foco, feedback de formulário, seleção de filtros e interação do gráfico. A URL conserva a seleção compartilhável; o servidor resolve novamente a combinação produto/variante/oferta. Não enviar tokens, cargos brutos, fila ou dados do adaptador ao navegador. Ocultar um botão não autoriza uma ação.

## Responsabilidades e limites

| Módulo | Escreve ou decide | Interface com os demais |
|---|---|---|
| `catalogo` | Categorias, produto, variante, imagem autorizada e publicação | Resolve slugs estáveis e variantes; compõe filtros com ofertas visíveis. |
| `busca` | Agrega resultados de produtos, categorias e guias | Só leitura; delega a `catalogo` e `guias` e serve `/api/busca`. |
| `montagem` | Monta o build público a partir de cards de várias categorias | Somente leitura; reusa `catalogo` (`listarCardsPorCategorias`) e `precos/vitrine`. |
| `guias` | Editorial, destaque e ordem dos produtos indicados | Referencia produtos por ID; só projeta os publicados. |
| `ofertas` | Loja, anúncio, vendedor, base de comparação, destino e ciclo de vida | Fornece oferta visível e valida destino de compra; não calcula preços. |
| `precos` | Observações manuais e regras por fonte | Consome a identidade imutável da oferta; devolve série e resumo do mesmo recorte. |
| `identidade` | Better Auth com adaptador Drizzle, OAuth Discord, sessão, vínculo e cargos | Oferece guardas de membro/moderador; usa ID local estável, nunca nome de exibição. Independe do bot. |
| `membros` | Favoritos, sugestões, avisos e alertas de preço próprios | Recebe o autor da sessão; entrega itens pendentes à revisão; dispara alertas pelo worker de preços. |
| `moderacao` | Orquestra publicação, decisões de fila e trilha de alterações | Chama os comandos dos domínios com a mesma transação; não duplica validação de destino ou preço. |
| `importacao` | Orquestra a importação por URL (rascunho) com extração + IA e retenção | Usa `ia` (orçamento/disjuntor) e `catalogo`/`ofertas` para gravar; nunca publica sozinho. |
| `mercadolivre` | Integração opcional com o Mercado Livre (OAuth, catálogo, página pública) | Devolve dados para o formulário; não gera link de afiliado. `medicao` é interna a `ofertas` (contadores de clique); `operacao` vive em `scripts/` e `/api/saude`, sem módulo próprio. |

O servidor consulta a participação e os cargos na guilda configurada com a credencial OAuth da conta. O prazo da confirmação limita o tempo de acesso após perda de vínculo. Se precisar renovar e o Discord falhar, negar a operação temporariamente, sem destruir favoritos nem bloquear o catálogo. A loja é responsável pelo checkout. A fonte de preços é independente do programa de afiliados: cadastrar o link não concede permissão para guardar ou exibir preços.

## Migrações, seed e operação

- Versionar esquema Drizzle e SQL revisado em `drizzle/`, incluindo as tabelas exigidas pela versão fixada do Better Auth. O adaptador e o domínio devem apontar para o mesmo tipo de PK de usuário. Não usar sincronização destrutiva automática. Migração já aplicada é imutável; correções usam nova migração.
- Caminho previsto: `docker compose up --build`, PostgreSQL saudável → um único executor aplica migrações pendentes → aplicativo pronto. Falha de migração bloqueia prontidão. Persistir banco em volume. Fixar Node LTS e pnpm; instalar pelo lockfile.
- Em mudança incompatível: adicionar coluna/relação, preencher dados, validar constraints, só então remover o formato antigo em versão posterior. Backup antes de operação destrutiva e restauração ensaiada em banco isolado.
- Carga explícita `scripts/seed-demo.ts` em banco local de demonstração, após migração. Uma transação em ordem de FK, IDs fixos, upsert pelas chaves de [Contratos](CONTRATOS.md); não truncar tabelas nem usar o relógio como chave. Datas podem ser relativas a uma data-base de teste, com os mesmos IDs. Marcar amostras fictícias e não cadastrar credenciais, contas reais ou links comissionados.
- Cobrir guia publicado, variantes do mesmo produto, duas ofertas distintas, oferta encerrada e janelas com zero, uma, várias e antigas observações. Repetir seed e verificar mesmas contagens e vínculos. CI prevista: banco limpo → migrações → seed duas vezes → testes de consulta, permissões e transições, tipos e build. Simular Discord apenas nos testes isolados.
- Antes do piloto real: configurar HTTPS, callback, cargos, política de privacidade e atendimento; confirmar titular, destinos, imagens e termos por fonte. Manter segredos por ambiente; restringir logs de autenticação. Verificar restauração, login sem cargo e acesso público durante falha do Discord. Coleta automática, bot e conciliação financeira não integram o caminho de requisição.
