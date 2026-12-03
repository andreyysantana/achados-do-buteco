import Link from "next/link";

import { GuiaForm, type GuiaEdicao } from "@/components/admin/guia-form";
import { Icone } from "@/components/icones";
import {
  BotaoLink,
  EstadoAcesso,
  EstadoErro,
  Paginacao,
  Selo,
  Tabela,
  Vazio,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { data } from "@/lib/formato";
import { adminGuias } from "@/modules/moderacao";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

export const metadata = { title: "Guias" };

export default async function AdminGuiasPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const id = primeiro(bruto.id);
  const resultado = await tentar(() =>
    adminGuias({ pagina, id: id || undefined }),
  );

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Guias</h1>
        <div className="mt-24">
          {resultado.status === 404 ? (
            <EstadoErro
              titulo="Guia não encontrado"
              mensagem="O identificador informado não existe."
              acao={
                <BotaoLink href="/admin/guias" variante="secundario" tamanho="sm">
                  Voltar à lista
                </BotaoLink>
              }
            />
          ) : resultado.tipo === "erro" ? (
            <EstadoErro />
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno="/admin/guias" />
          )}
        </div>
      </main>
    );
  }

  const { itens, guia, produtos } = resultado.data;
  const guiaEdicao: GuiaEdicao | undefined = guia
    ? {
        id: guia.id,
        versao: guia.versao,
        estado: guia.estado === "publicado" ? "publicado" : "rascunho",
        titulo: guia.titulo,
        slug: guia.slug,
        resumo: guia.resumo,
        conteudo: guia.conteudo,
        destaque: guia.destaque,
        itens: guia.itens,
      }
    : undefined;

  return (
    <main id="conteudo-admin">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Guias</h1>
          <p className="t-small muted mt-8">
            {resultado.data.total}{" "}
            {resultado.data.total === 1 ? "guia" : "guias"} no total.
          </p>
        </div>
        <BotaoLink href="/admin/guias" variante="primario" tamanho="sm" icone="mais">
          Novo guia
        </BotaoLink>
      </div>

      {itens.length ? (
        <>
          <Tabela legenda="Guias editoriais, inclusive rascunhos.">
            <thead>
              <tr>
                <th scope="col">Título</th>
                <th scope="col">Estado</th>
                <th scope="col">Destaque</th>
                <th scope="col">Publicado em</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="t-small" style={{ fontWeight: 600 }}>
                      {item.titulo}
                    </span>
                    <br />
                    <span className="mono subtle">{item.slug}</span>
                  </td>
                  <td>
                    <Selo tom={item.estado === "publicado" ? "sucesso" : "neutra"}>
                      {item.estado}
                    </Selo>
                  </td>
                  <td>
                    {item.destaque ? (
                      <Selo tom="marca" icone="brilho">
                        destaque
                      </Selo>
                    ) : (
                      <span className="subtle">-</span>
                    )}
                  </td>
                  <td className="t-small muted">
                    {item.publicadoEm ? (
                      <time dateTime={item.publicadoEm}>{data(item.publicadoEm)}</time>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>
                    <div className="linha" style={{ gap: "var(--space-4)" }}>
                      <Link
                        href={`/admin/guias?id=${item.id}`}
                        className="btn btn-fantasma btn-sm"
                      >
                        <Icone nome="editar" size={14} /> Editar
                      </Link>
                      {item.estado === "publicado" ? (
                        <Link href={item.url} className="btn btn-fantasma btn-sm">
                          <Icone nome="olho" size={14} /> Ver
                        </Link>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao
            base="/admin/guias"
            pagina={resultado.data.pagina}
            total={resultado.data.total}
            parametros={{ id }}
          />
        </>
      ) : (
        <Vazio icone="editar" titulo="Nenhum guia ainda">
          Crie o primeiro guia no editor abaixo.
        </Vazio>
      )}

      <section className="secao" aria-labelledby="titulo-editor">
        <h2 id="titulo-editor" className="t-title">
          {guia ? `Editar: ${guia.titulo}` : "Novo guia"}
        </h2>
        <div className="mt-16">
          <GuiaForm
            key={guia ? `${guia.id}:${guia.versao}` : "novo"}
            produtos={produtos}
            guia={guiaEdicao}
          />
        </div>
      </section>
    </main>
  );
}
