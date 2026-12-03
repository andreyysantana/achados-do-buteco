import Link from "next/link";
import { redirect } from "next/navigation";

import { EntrarDiscord } from "@/components/entrar-discord";
import { Icone, Logo } from "@/components/icones";
import { BotaoExterno, BotaoLink, Card, Selo } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { estadoEntrar } from "@/modules/identidade";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string | undefined {
  if (Array.isArray(valor)) return valor[0];
  return valor;
}

export const metadata = {
  title: "Entrar",
  description:
    "Entre com o Discord para salvar favoritos, enviar sugestões e avisar sobre ofertas.",
};

export default async function EntrarPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const retorno = primeiro(bruto.retorno);
  const erro = primeiro(bruto.error);
  const resultado = await tentar(() => estadoEntrar(retorno));

  if (!resultado.ok) {
    const indisponivel = resultado.tipo === "indisponivel";
    return (
      <main id="conteudo" className="container pagina entrar-wrap">
        <Card className="entrar-card">
          <span className="vazio-icone">
            <Icone nome="alerta" size={20} />
          </span>
          <h1 className="t-title">
            {indisponivel ? "Login indisponível" : "Retorno de login inválido"}
          </h1>
          <p className="t-small muted">
            {indisponivel
              ? "O login com o Discord não está configurado nesta instalação. O catálogo público segue disponível."
              : "O endereço de retorno informado não é local a esta instalação. Volte ao catálogo ou tente entrar novamente pelo botão principal."}
          </p>
          <div className="linha" style={{ justifyContent: "center" }}>
            <BotaoLink href={indisponivel ? "/produtos" : "/entrar"} variante="primario" tamanho="sm">
              {indisponivel ? "Ver catálogo" : "Ir para o login"}
            </BotaoLink>
            {!indisponivel ? (
              <BotaoLink href="/produtos" variante="fantasma" tamanho="sm">
                Ver catálogo
              </BotaoLink>
            ) : null}
          </div>
        </Card>
      </main>
    );
  }

  const estado = resultado.data;

  if (estado.estado === "membro") {
    const destino =
      estado.retorno && !estado.retorno.startsWith("/entrar")
        ? estado.retorno
        : "/minha-area";
    redirect(destino);
  }

  const destino =
    estado.retorno && !estado.retorno.startsWith("/entrar")
      ? estado.retorno
      : "/minha-area";

  return (
    <main id="conteudo" className="container pagina entrar-wrap">
      <Card className="entrar-card">
        <span className="vazio-icone">
          <Logo size={32} />
        </span>
        <h1 className="t-title">Entrar no Achados do Buteco</h1>
        <p className="t-small muted">
          O login usa o Discord para confirmar que você participa do Buteco dos
          Devs. O catálogo continua aberto sem conta.
        </p>

        {estado.estado === "deslogado" ? (
          <>
            <ul className="lista-beneficios t-small">
              <li>Salvar achados nos favoritos.</li>
              <li>Enviar sugestões de produtos para a curadoria.</li>
              <li>Avisar quando uma oferta encerrar.</li>
            </ul>
            {erro === "access_denied" ? (
              <p className="estado-aviso" role="status">
                <Icone nome="info" size={16} /> Você recusou a autorização no
                Discord. Pode tentar de novo quando quiser.
              </p>
            ) : erro ? (
              <p className="estado-aviso" role="status">
                <Icone nome="info" size={16} /> A confirmação expirou ou falhou.
                Entre novamente.
              </p>
            ) : null}
            <EntrarDiscord retorno={destino} />
            <p className="t-caption subtle">
              Ao entrar, você será levado ao Discord em uma nova etapa. Leia o{" "}
              <Link href="/privacidade" className="link">
                aviso de privacidade
              </Link>
              .
            </p>
          </>
        ) : null}

        {estado.estado === "fora_da_guilda" ? (
          <>
            <Selo tom="aviso" icone="alerta">
              Conta fora da comunidade
            </Selo>
            <p className="t-small muted">
              Sua conta foi autenticada, mas não está no servidor do Buteco. Entre
              na comunidade e tente novamente.
            </p>
            <div className="linha" style={{ justifyContent: "center" }}>
              {estado.conviteUrl ? (
                <BotaoExterno
                  href={estado.conviteUrl}
                  target="_blank"
                  rel="noopener"
                  variante="primario"
                  tamanho="sm"
                  icone="externo"
                >
                  Abrir convite
                </BotaoExterno>
              ) : null}
              <BotaoLink href="/produtos" variante="secundario" tamanho="sm">
                Continuar vendo o catálogo
              </BotaoLink>
            </div>
          </>
        ) : null}

        {estado.estado === "indisponivel" ? (
          <>
            <div className="estado-erro" role="alert">
              <Icone nome="alerta" size={18} />
              <p className="t-small">
                Não foi possível falar com o Discord agora. O catálogo público
                segue disponível.
              </p>
            </div>
            <div className="linha" style={{ justifyContent: "center" }}>
              <BotaoLink href="/entrar" variante="primario" tamanho="sm">
                Tentar de novo
              </BotaoLink>
              <BotaoLink href="/produtos" variante="secundario" tamanho="sm">
                Ver catálogo
              </BotaoLink>
            </div>
          </>
        ) : null}

        {estado.estado === "nao_configurado" ? (
          <>
            <div className="estado-erro" role="alert">
              <Icone nome="alerta" size={18} />
              <p className="t-small">
                O login com o Discord ainda não foi configurado nesta instalação.
                O catálogo público segue disponível.
              </p>
            </div>
            <div className="linha" style={{ justifyContent: "center" }}>
              <BotaoLink href="/produtos" variante="primario" tamanho="sm">
                Ver catálogo
              </BotaoLink>
            </div>
          </>
        ) : null}

        {estado.estado === "deslogado" ? (
          <Link href="/produtos" className="pular-link-inline">
            Continuar sem entrar
          </Link>
        ) : null}
      </Card>
    </main>
  );
}
