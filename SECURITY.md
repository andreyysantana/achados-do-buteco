# Segurança

## Como reportar uma vulnerabilidade

Não abra issue pública para falhas de segurança. Envie um e-mail para
`contato@verticeeng.com.br` (ou o contato mantido no `README`) com:

- descrição da falha e impacto;
- passos para reproduzir;
- versão/commit afetado.

Você receberá confirmação de recebimento; correções críticas são priorizadas.

## Boas práticas

- Nunca comite segredos (`.env`, tokens, senhas). O `.env` é ignorado.
- Rode `pnpm audit --prod` antes de releases; mantenha dependências atualizadas.
- A aplicação valida origem e permissão no servidor em toda ação administrativa.

## Escopo

Este é um projeto comunitário de catálogo de recomendações. Não executa compras
nem armazena dados de cartão; links de compra são de afiliado informados
manualmente pela curadoria.
