import Link from "next/link";

import { OfertaForm } from "@/components/admin/oferta-form";
import { Icone } from "@/components/icones";
import {
  EstadoAcesso,
  EstadoErro,
  Paginacao,
  Selo,
  Tabela,
  Vazio,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { adminOfertas } from "@/modules/moderacao";
import { estadosOferta } from "@/modules/ofertas";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

const ESTADOS = ["rascunho", "ativa", "em_revisao", "encerrada"] as const;
type EstadoFiltro = (typeof ESTADOS)[number];

function estadoValido(valor: string): EstadoFiltro | undefined {
  return (ESTADOS as readonly string[]).includes(valor)
    ? (valor as EstadoFiltro)
    : undefined;
}

function tomEstado(estado: string) {
  return estado === "ativa"
    ? "sucesso"
    : estado === "em_revisao"
      ? "aviso"
      : estado === "encerrada"
        ? "perigo"
        : "neutra";
}

export const metadata = { title: "Ofertas" };

export default async function AdminOfertasPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const estado = primeiro(bruto.estado);
  const filtro = estadoValido(estado);
  const resultado = await tentar(() =>
    adminOfertas({ pagina, estado: filtro }),
  );

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Ofertas</h1>
        <div className="mt-24">
          {resultado.tipo === "erro" && resultado.status !== 400 ? (
            <EstadoErro />
          ) : resultado.status === 400 ? (
            <div className="estado-aviso" role="alert">
              <Icone nome="alerta" size={16} />
              <p className="t-small">
                Filtro de estado inválido.{" "}
                <Link href="/admin/ofertas" className="link">
                  Limpar filtro
                </Link>
                .
              </p>
            </div>
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno="/admin/ofertas" />
          )}
        </div>
      </main>
    );
  }

  return (
    <main id="conteudo-admin">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Ofertas</h1>
          <p className="t-small muted mt-8">
            {resultado.data.total}{" "}
            {resultado.data.total === 1 ? "oferta" : "ofertas"} no total. Criação
            sempre em rascunho.
          </p>
        </div>
      </div>

      <div className="seg" role="group" aria-label="Filtrar por estado">
        <Link href="/admin/ofertas" className="seg-item" aria-current={!estado ? "true" : undefined}>
          Todas
        </Link>
        {ESTADOS.map((valor) => (
          <Link
            key={valor}
            href={`/admin/ofertas?estado=${valor}`}
            className="seg-item"
            aria-current={estado === valor ? "true" : undefined}
          >
            {estadosOferta[
              valor === "rascunho"
                ? "draft"
                : valor === "ativa"
                  ? "active"
                  : valor === "em_revisao"
                    ? "under_review"
                    : "ended"
            ]}
          </Link>
        ))}
      </div>

      {resultado.data.itens.length ? (
        <>
          <div className="mt-16">
            <Tabela legenda="Ofertas cadastradas e seus estados.">
              <thead>
                <tr>
                  <th scope="col">Produto / variante</th>
                  <th scope="col">Loja</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Anúncio</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {resultado.data.itens.map((oferta) => (
                  <tr key={oferta.id}>
                    <td>
                      <span className="t-small" style={{ fontWeight: 600 }}>
                        {oferta.produto.titulo}
                      </span>
                      <br />
                      <span className="t-caption subtle">{oferta.variante.nome}</span>
                    </td>
                    <td className="t-small">{oferta.loja.nome}</td>
                    <td>
                      <Selo tom={tomEstado(oferta.estado)}>{oferta.estado}</Selo>
                    </td>
                    <td className="mono subtle">{oferta.anuncioRef ?? "-"}</td>
                    <td>
                      <Link
                        href={`/admin/ofertas/${oferta.id}`}
                        className="btn btn-fantasma btn-sm"
                      >
                        <Icone nome="editar" size={14} /> Abrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </div>
          <Paginacao
            base="/admin/ofertas"
            pagina={resultado.data.pagina}
            total={resultado.data.total}
            parametros={{ estado }}
          />
        </>
      ) : (
        <div className="mt-16">
          <Vazio icone="loja" titulo="Nenhuma oferta neste filtro">
            Crie uma oferta no formulário abaixo ou ajuste o filtro de estado.
          </Vazio>
        </div>
      )}

      <section className="secao" aria-labelledby="titulo-nova-oferta">
        <h2 id="titulo-nova-oferta" className="t-title">
          Nova oferta
        </h2>
        <p className="t-small muted mt-8">
          A oferta nasce como rascunho; publicar exige checagem de destino.
        </p>
        <div className="mt-16">
          <OfertaForm lojas={resultado.data.lojas} variantes={resultado.data.variantes} />
        </div>
      </section>
    </main>
  );
}
