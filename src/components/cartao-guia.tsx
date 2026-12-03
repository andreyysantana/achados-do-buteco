import Link from "next/link";

import { data } from "@/lib/formato";
import type { ResumoGuia } from "@/modules/guias";
import { Selo } from "./ui";

export function CartaoGuia({
  guia,
  qtdProdutos,
}: {
  guia: ResumoGuia;
  qtdProdutos?: number;
}) {
  return (
    <article className="card card-link">
      <div className="card-topo">
        {guia.destaque ? (
          <Selo tom="marca" icone="brilho">
            Guia em destaque
          </Selo>
        ) : (
          <Selo icone="grafico">Guia</Selo>
        )}
        <span className="t-caption subtle">
          <time dateTime={guia.publicadoEm ?? undefined}>
            {data(guia.publicadoEm)}
          </time>
        </span>
      </div>
      <h3 className="t-title" style={{ fontSize: 18 }}>
        <Link href={guia.url} className="card-esticado">
          {guia.titulo}
        </Link>
      </h3>
      <p className="card-texto mt-8">{guia.resumo}</p>
      <div className="card-rodape">
        <span className="t-caption muted">
          {qtdProdutos !== undefined
            ? `${qtdProdutos} ${qtdProdutos === 1 ? "produto" : "produtos"}`
            : "Recomendações editoriais"}
        </span>
        <span className="t-caption subtle" aria-hidden="true">
          Ler guia →
        </span>
      </div>
    </article>
  );
}
