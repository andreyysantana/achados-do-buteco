import Link from "next/link";

import { Icone } from "@/components/icones";
import {
  BotaoLink,
  Card,
  EstadoAcesso,
  EstadoErro,
  Selo,
  Tabela,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { data, plural } from "@/lib/formato";
import { adminDashboard, adminRevisao } from "@/modules/moderacao";

export const metadata = { title: "Visão geral" };

function esperando(iso: string | null): string {
  if (!iso) return "-";
  const dias = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000),
  );
  if (dias === 0) return "hoje";
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

export default async function AdminPage() {
  const resultado = await tentar(() => adminDashboard());

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Visão geral</h1>
        <div className="mt-24">
          <EstadoAcesso tipo={resultado.tipo} retorno="/admin" />
        </div>
      </main>
    );
  }

  const { sugestoesPendentes, avisosPendentes, ofertasEmRevisao } = resultado.data;
  const totalPendencias = sugestoesPendentes + avisosPendentes + ofertasEmRevisao;
  const fila = await tentar(() => adminRevisao());

  const conclusao =
    totalPendencias === 0
      ? "Fila limpa: nada esperando revisão"
      : `${totalPendencias} ${plural(totalPendencias, "item precisa", "itens precisam")} de revisão`;

  return (
    <main id="conteudo-admin">
      <h1 className="t-display">{conclusao}</h1>
      <p className="t-small muted mt-8">
        Acompanhe pendências de sugestões, avisos de oferta e ofertas suspensas.
      </p>

      {totalPendencias > 0 ? (
        <div className="admin-alertas mt-24">
          {ofertasEmRevisao > 0 ? (
            <div className="estado-aviso">
              <Icone nome="alerta" size={18} />
              <p className="t-small">
                {ofertasEmRevisao}{" "}
                {plural(ofertasEmRevisao, "oferta está", "ofertas estão")} em revisão
                e sem compra.{" "}
                <Link href="/admin/ofertas?estado=em_revisao" className="link">
                  Revisar ofertas
                </Link>
              </p>
            </div>
          ) : null}
          {avisosPendentes > 0 ? (
            <div className="estado-aviso">
              <Icone nome="info" size={18} />
              <p className="t-small">
                {avisosPendentes}{" "}
                {plural(avisosPendentes, "aviso aguarda", "avisos aguardam")}{" "}
                decisão.{" "}
                <Link href="/admin/revisao?tipo=aviso" className="link">
                  Abrir avisos
                </Link>
              </p>
            </div>
          ) : null}
          {sugestoesPendentes > 0 ? (
            <div className="estado-aviso">
              <Icone nome="mais" size={18} />
              <p className="t-small">
                {sugestoesPendentes}{" "}
                {plural(sugestoesPendentes, "sugestão aguarda", "sugestões aguardam")}{" "}
                triagem.{" "}
                <Link href="/admin/revisao?tipo=sugestao" className="link">
                  Abrir sugestões
                </Link>
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="metrics mt-24">
        <div className="kpi">
          <span className="rotulo">Sugestões pendentes</span>
          <span className="num">{sugestoesPendentes}</span>
          <span className="t-caption subtle">fila de revisão</span>
        </div>
        <div className="kpi">
          <span className="rotulo">Avisos pendentes</span>
          <span className="num">{avisosPendentes}</span>
          <span className="t-caption subtle">agrupados por oferta</span>
        </div>
        <div className="kpi">
          <span className="rotulo">Ofertas em revisão</span>
          <span className="num">{ofertasEmRevisao}</span>
          <span className="t-caption subtle">compra suspensa</span>
        </div>
        <Link href="/admin/produtos" className="kpi">
          <span className="rotulo">Produtos</span>
          <span className="num">
            <Icone nome="caixa" size={20} />
          </span>
          <span className="t-caption subtle">gerenciar catálogo</span>
        </Link>
        <Link href="/admin/guias" className="kpi">
          <span className="rotulo">Guias</span>
          <span className="num">
            <Icone nome="editar" size={20} />
          </span>
          <span className="t-caption subtle">editorial</span>
        </Link>
      </div>

      <section className="secao" aria-labelledby="titulo-fila">
        <div className="cabecalho-secao">
          <h2 id="titulo-fila" className="t-title">
            Fila de revisão
          </h2>
          <BotaoLink href="/admin/revisao" variante="secundario" tamanho="sm">
            Abrir fila
          </BotaoLink>
        </div>
        {!fila.ok ? (
          <EstadoErro
            titulo="Não foi possível carregar a fila"
            mensagem="Abra a página de revisão para tentar novamente."
          />
        ) : fila.data.itens.length ? (
          <Tabela legenda="Itens aguardando decisão da moderação.">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Tipo</th>
                <th scope="col">Esperando</th>
                <th scope="col">Ação</th>
              </tr>
            </thead>
            <tbody>
              {fila.data.itens.slice(0, 6).map((item) => (
                <tr key={`${item.tipo}-${item.id}`}>
                  <td>
                    {item.tipo === "sugestao" ? (
                      <span className="t-small">{item.descricao}</span>
                    ) : (
                      <span className="t-small">
                        Aviso de oferta · {item.avisos.length}{" "}
                        {plural(item.avisos.length, "registro", "registros")}
                      </span>
                    )}
                  </td>
                  <td>
                    <Selo tom={item.tipo === "sugestao" ? "info" : "aviso"}>
                      {item.tipo === "sugestao" ? "Sugestão" : "Aviso"}
                    </Selo>
                  </td>
                  <td className="t-small muted">
                    {esperando(
                      item.tipo === "sugestao"
                        ? item.criadoEm
                        : (item.avisos[0]?.criadoEm ?? null),
                    )}
                  </td>
                  <td>
                    <Link href="/admin/revisao" className="link t-small">
                      Revisar
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        ) : (
          <Card>
            <div className="linha">
              <Selo tom="sucesso" icone="check">
                Nada esperando
              </Selo>
              <span className="t-small muted">
                A fila está vazia. Última conferência em {data(new Date().toISOString())}.
              </span>
            </div>
          </Card>
        )}
      </section>
    </main>
  );
}
