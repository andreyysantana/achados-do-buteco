import Link from "next/link";

import { Card } from "@/components/ui";

export const metadata = {
  title: "Aviso de privacidade",
  description:
    "Como o Achados do Buteco trata conta, vínculo com a comunidade, favoritos, sugestões e métricas.",
};

export default function PrivacidadePage() {
  return (
    <main id="conteudo" className="container pagina">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/">Início</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Privacidade</span>
      </nav>

      <div className="prosa" style={{ maxWidth: "720px" }}>
        <h1 className="t-display" style={{ color: "var(--text-default)" }}>
          Aviso de privacidade
        </h1>
        <p className="t-caption subtle mt-8">
          Última atualização:{" "}
          <time dateTime="2026-01-01">01/01/2026</time> · instalação de
          demonstração
        </p>

        <p className="mt-24">
          O Achados do Buteco é um catálogo comunitário. Esta instalação é mantida
          pelo Buteco dos Devs e trata o mínimo de dados necessário para oferecer
          recomendações e recursos de membros. O catálogo público funciona sem
          login.
        </p>

        <h2>Quais dados tratamos</h2>
        <p>
          Ao entrar com Discord, recebemos identificadores da sua conta e a
          confirmação de participação e cargos na comunidade configurada. Guardamos
          apenas o necessário para verificar seu vínculo, exibir seu nome e
          autorizar recursos de membro ou moderação. Não armazenamos sua senha do
          Discord.
        </p>

        <h2>Favoritos, sugestões e avisos</h2>
        <p>
          Favoritos, sugestões de produtos e avisos de oferta são vinculados à sua
          conta local. Eles são usados para montar sua área pessoal e alimentar a
          fila de revisão da moderação. Você pode remover favoritos a qualquer
          momento.
        </p>

        <h2>Métricas</h2>
        <p>
          Quando habilitadas, contamos cliques por oferta e dia de forma agregada,
          sem cookie de medição, IP ou identificação pessoal no contador. Cliques
          não representam vendas nem comissão recebida. Nesta demonstração, a
          medição está desligada por padrão.
        </p>

        <h2>Cookies e sessão</h2>
        <p>
          Usamos cookies de sessão do provedor de autenticação, marcados como
          HttpOnly. Não usamos cookies de publicidade. Sem login, você continua
          navegando no catálogo normalmente.
        </p>

        <h2>Links de afiliado</h2>
        <p>
          As páginas podem conter links de afiliado para lojas externas. Ao clicar,
          você sai do Achados do Buteco e passa a seguir as políticas da loja de
          destino. Não enviamos seus dados de conta para a loja.
        </p>

        <h2>Retenção e seus direitos</h2>
        <p>
          Mantemos dados de conta enquanto o vínculo existir e pelo tempo
          necessário para auditoria de moderação. Você pode solicitar correção ou
          exclusão dos seus dados pelo canal de contato abaixo.
        </p>

        <Card className="caixa-contato mt-24">
          <h2 className="t-heading" style={{ marginTop: 0 }}>
            Contato
          </h2>
          <p className="t-small muted mt-8">
            Para correção ou exclusão de dados, fale com a moderação no servidor do
            Buteco dos Devs. Esta é uma instalação de demonstração: nenhum dado real
            de produção é usado nos exemplos.
          </p>
          <Link href="/entrar" className="link t-small">
            Entrar na comunidade
          </Link>
        </Card>
      </div>
    </main>
  );
}
