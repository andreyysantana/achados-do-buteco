import type { ReactNode } from "react";

import { CabecalhoPublico } from "@/components/cabecalho-publico";
import { RodapePublico } from "@/components/rodape-publico";
import { urlHttps } from "@/modules/contratos";
import { usuarioAtual } from "@/modules/identidade";

export default async function LayoutPublico({
  children,
}: {
  children: ReactNode;
}) {
  let usuario: { nome: string; imagem: string | null } | null = null;
  try {
    usuario = await usuarioAtual();
  } catch {
    usuario = null;
  }

  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;
  const demo = process.env.DEMO_SEED_ENABLED === "true";

  return (
    <>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <CabecalhoPublico logado={Boolean(usuario)} nome={usuario?.nome} imagem={usuario?.imagem ?? null} />
      {demo ? (
        <div className="faixa-demo" role="note">
          Ambiente de demonstração: os dados, preços e links são fictícios.
        </div>
      ) : null}
      {children}
      <RodapePublico
        conviteUrl={conviteUrl}
        ano={new Date().getFullYear()}
        demo={demo}
      />
    </>
  );
}
