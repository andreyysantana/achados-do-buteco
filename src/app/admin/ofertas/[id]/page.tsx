import Link from "next/link";
import { notFound } from "next/navigation";

import { OfertaForm } from "@/components/admin/oferta-form";
import { OfertaTransicoes, RegistrarPreco } from "@/components/admin/oferta-acoes";
import { OfertaVersaoProvider } from "@/components/admin/oferta-versao";
import {
  Card,
  EstadoAcesso,
  EstadoErro,
  Selo,
  Tabela,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { dataHora, moeda } from "@/lib/formato";
import { adminOferta, adminOfertas } from "@/modules/moderacao";

type Params = Promise<{ id: string }>;

export const metadata = { title: "Editar oferta" };

export default async function AdminOfertaPage({ params }: { params: Params }) {
  const { id } = await params;
  const [resultado, lista] = await Promise.all([
    tentar(() => adminOferta(id)),
    tentar(() => adminOfertas({ pagina: 1 })),
  ]);

  if (!resultado.ok) {
    if (resultado.status === 404) notFound();
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Editar oferta</h1>
        <div className="mt-24">
          {resultado.tipo === "erro" ? (
            <EstadoErro />
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno={`/admin/ofertas/${id}`} />
          )}
        </div>
      </main>
    );
  }

  const oferta = resultado.data;
  const lojas = lista.ok ? lista.data.lojas : [];
  const variantes = lista.ok ? lista.data.variantes : [];

  return (
    <main id="conteudo-admin">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/admin/ofertas">Ofertas</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">
          {oferta.produto.titulo} · {oferta.variante.nome}
        </span>
      </nav>
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Editar oferta</h1>
          <p className="t-small muted mt-8">
            {oferta.loja.nome} · anúncio <span className="mono">{oferta.anuncioRef}</span>
          </p>
        </div>
        <Selo
          tom={
            oferta.estado === "ativa"
              ? "sucesso"
              : oferta.estado === "em_revisao"
                ? "aviso"
                : oferta.estado === "encerrada"
                  ? "perigo"
                  : "neutra"
          }
        >
          {oferta.estado}
        </Selo>
      </div>

      <OfertaVersaoProvider versaoInicial={oferta.versao}>
        <div className="cols mt-24">
          <div className="pilha" style={{ gap: "var(--space-24)" }}>
            <OfertaForm
            lojas={lojas}
            variantes={variantes}
            oferta={{
              id: oferta.id,
              versao: oferta.versao,
              estado: oferta.estado,
              varianteId: oferta.varianteId,
              lojaId: oferta.lojaId,
              anuncioRef: oferta.anuncioRef,
              vendedorRef: oferta.vendedorRef,
              urlAfiliada: oferta.urlAfiliada,
              rotuloAfiliado: oferta.rotuloAfiliado,
            }}
          />

          <section className="form-card" aria-labelledby="titulo-observacoes">
            <h2 id="titulo-observacoes" className="t-heading">
              Observações de preço
            </h2>
            {oferta.observacoes.length ? (
              <div className="mt-12">
                <Tabela legenda="Observações de preço registradas para esta oferta.">
                  <thead>
                    <tr>
                      <th scope="col">Data</th>
                      <th scope="col" className="num">
                        Preço
                      </th>
                      <th scope="col">Fonte</th>
                      <th scope="col">Condição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {oferta.observacoes.map((observacao) => (
                      <tr key={observacao.id}>
                        <td>
                          <time dateTime={observacao.observadoEm ?? undefined}>
                            {dataHora(observacao.observadoEm)}
                          </time>
                        </td>
                        <td className="num mono">{moeda(observacao.centavos)}</td>
                        <td className="mono subtle">{observacao.fonteRef}</td>
                        <td className="t-small">{observacao.condicao ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </Tabela>
              </div>
            ) : (
              <p className="t-small muted mt-8">
                Nenhuma observação autorizada para exibição.
              </p>
            )}
          </section>

          <section aria-labelledby="titulo-eventos">
            <h2 id="titulo-eventos" className="t-heading">
              Auditoria
            </h2>
            {oferta.eventos.length ? (
              <ul className="pilha sr-lista mt-12">
                {oferta.eventos.map((evento) => (
                  <li key={evento.id}>
                    <Card>
                      <div className="linha" style={{ justifyContent: "space-between" }}>
                        <span className="mono">{evento.acao}</span>
                        <span className="t-caption subtle">
                          <time dateTime={evento.ocorridoEm ?? undefined}>
                            {dataHora(evento.ocorridoEm)}
                          </time>
                        </span>
                      </div>
                      {evento.motivo ? (
                        <p className="t-small muted mt-8">{evento.motivo}</p>
                      ) : null}
                    </Card>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-small muted mt-8">Sem eventos registrados.</p>
            )}
          </section>
        </div>

        <div className="pilha" style={{ gap: "var(--space-24)" }}>
          <OfertaTransicoes
            oferta={{
              id: oferta.id,
              versao: oferta.versao,
              destinos: [...oferta.destinos],
            }}
          />
          <RegistrarPreco
            ofertaId={oferta.id}
            varianteId={oferta.varianteId}
            fontes={oferta.fontes.map((fonte) => ({
              fonteRef: fonte.fonteRef,
              condicao: fonte.condicao,
            }))}
          />
          </div>
        </div>
      </OfertaVersaoProvider>
    </main>
  );
}
