import Link from "next/link";

import { AlertasLista } from "@/components/alertas-lista";
import { EstadoAcesso, EstadoErro } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { urlHttps } from "@/modules/contratos";
import { minhaArea } from "@/modules/membros";

export const metadata = { title: "Alertas de preço" };

export default async function AlertasPage() {
  const resultado = await tentar(() => minhaArea());
  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;

  return (
    <main id="conteudo" className="container pagina">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/minha-area">Minha área</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Alertas de preço</span>
      </nav>
      <h1 className="t-display">Alertas de preço</h1>
      <p className="t-small muted mt-8">
        Acompanhe os alvos que você criou. O aviso aparece aqui quando uma
        observação elegível atingir o preço-alvo.
      </p>

      <nav className="tabs mt-24" aria-label="Seções da minha área">
        <Link href="/minha-area" className="tab">
          Visão geral
        </Link>
        <Link href="/minha-area/favoritos" className="tab">
          Favoritos
        </Link>
        <Link href="/minha-area/sugestoes" className="tab">
          Sugestões
        </Link>
        <Link href="/minha-area/alertas" className="tab" aria-current="page">
          Alertas
        </Link>
      </nav>

      {!resultado.ok ? (
        resultado.tipo === "erro" ? (
          <EstadoErro
            acao={
              <Link href="/minha-area/alertas" className="btn btn-secundario btn-sm">
                Tentar de novo
              </Link>
            }
          />
        ) : (
          <EstadoAcesso
            tipo={resultado.tipo}
            retorno="/minha-area/alertas"
            conviteUrl={conviteUrl}
          />
        )
      ) : (
        <AlertasLista />
      )}
    </main>
  );
}
