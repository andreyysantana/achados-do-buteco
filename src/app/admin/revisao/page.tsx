import Link from "next/link";

import { RevisaoDecisao } from "@/components/admin/revisao-decisao";
import { Icone } from "@/components/icones";
import {
  BotaoLink,
  Card,
  EstadoAcesso,
  EstadoErro,
  Paginacao,
  Selo,
  Vazio,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { data, dataHora, plural } from "@/lib/formato";
import { adminRevisao } from "@/modules/moderacao";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

export const metadata = { title: "Revisão" };

export default async function AdminRevisaoPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const tipoBruto = primeiro(bruto.tipo);
  const tipo = tipoBruto === "sugestao" || tipoBruto === "aviso" ? tipoBruto : undefined;
  const resultado = await tentar(() => adminRevisao({ pagina, tipo }));

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Revisão</h1>
        <div className="mt-24">
          {resultado.status === 400 ? (
            <div className="estado-aviso" role="alert">
              <Icone nome="alerta" size={16} />
              <p className="t-small">
                Filtro de tipo inválido.{" "}
                <Link href="/admin/revisao" className="link">
                  Ver tudo
                </Link>
                .
              </p>
            </div>
          ) : resultado.tipo === "erro" ? (
            <EstadoErro />
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno="/admin/revisao" />
          )}
        </div>
      </main>
    );
  }

  return (
    <main id="conteudo-admin">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Revisão</h1>
          <p className="t-small muted mt-8">
            {resultado.data.total}{" "}
            {plural(resultado.data.total, "item na fila", "itens na fila")}.
            Avisos repetidos da mesma oferta aparecem agrupados.
          </p>
        </div>
      </div>

      <nav className="tabs" aria-label="Filtrar fila">
        <Link
          href="/admin/revisao"
          className="tab"
          aria-current={!tipo ? "page" : undefined}
        >
          Tudo
        </Link>
        <Link
          href="/admin/revisao?tipo=sugestao"
          className="tab"
          aria-current={tipo === "sugestao" ? "page" : undefined}
        >
          Sugestões
        </Link>
        <Link
          href="/admin/revisao?tipo=aviso"
          className="tab"
          aria-current={tipo === "aviso" ? "page" : undefined}
        >
          Avisos de oferta
        </Link>
      </nav>

      {resultado.data.itens.length ? (
        <ul className="pilha sr-lista">
          {resultado.data.itens.map((item) =>
            item.tipo === "sugestao" ? (
              <li key={`sugestao-${item.id}`}>
                <Card>
                  <div className="linha" style={{ justifyContent: "space-between" }}>
                    <Selo tom="info" icone="mais">
                      Sugestão de produto
                    </Selo>
                    <span className="t-caption subtle">
                      <time dateTime={item.criadoEm ?? undefined}>
                        {data(item.criadoEm)}
                      </time>
                    </span>
                  </div>
                  <p className="t-small mt-8">{item.descricao}</p>
                  {item.url ? (
                    <p className="t-caption subtle mt-8">
                      <Icone nome="link" size={12} /> {item.url}
                    </p>
                  ) : null}
                  <div className="linha mt-16">
                    <RevisaoDecisao
                      tipo="sugestao"
                      ids={item.ids}
                      alvo={item.descricao}
                    />
                  </div>
                </Card>
              </li>
            ) : (
              <li key={`aviso-${item.id}`}>
                <Card>
                  <div className="linha" style={{ justifyContent: "space-between" }}>
                    <Selo tom="aviso" icone="alerta">
                      Avisos de oferta
                    </Selo>
                    <span className="contador-badge" aria-label={`${item.avisos.length} avisos`}>
                      {item.avisos.length}
                    </span>
                  </div>
                  <p className="t-small mt-8">
                    {item.avisos.length}{" "}
                    {plural(item.avisos.length, "aviso", "avisos")} para a mesma
                    oferta.
                  </p>
                  <ul className="pilha sr-lista mt-8" style={{ gap: "var(--space-4)" }}>
                    {item.avisos.map((aviso) => (
                      <li key={aviso.id} className="t-caption muted">
                        <time dateTime={aviso.criadoEm ?? undefined}>
                          {dataHora(aviso.criadoEm)}
                        </time>{" "}
                        — {aviso.motivo}
                      </li>
                    ))}
                  </ul>
                  <div className="linha mt-16">
                    <Link
                      href={`/admin/ofertas/${item.ofertaId}`}
                      className="btn btn-secundario btn-sm"
                    >
                      <Icone nome="loja" size={14} /> Abrir oferta
                    </Link>
                    <RevisaoDecisao
                      tipo="aviso"
                      ids={item.ids}
                      alvo={`oferta ${item.ofertaId}`}
                    />
                  </div>
                </Card>
              </li>
            ),
          )}
        </ul>
      ) : (
        <Vazio
          icone="check"
          titulo="Fila vazia — nada esperando revisão"
          acao={
            <BotaoLink href="/admin" variante="secundario" tamanho="sm">
              Voltar à visão geral
            </BotaoLink>
          }
        >
          Novas sugestões e avisos de membros aparecem aqui.
        </Vazio>
      )}

      <Paginacao
        base="/admin/revisao"
        pagina={resultado.data.pagina}
        total={resultado.data.total}
        parametros={{ tipo }}
      />
    </main>
  );
}
