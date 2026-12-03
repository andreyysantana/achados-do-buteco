import Link from "next/link";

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
import { adminProdutos } from "@/modules/moderacao";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

export const metadata = { title: "Produtos" };

export default async function AdminProdutosPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const resultado = await tentar(() => adminProdutos({ pagina }));

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Produtos</h1>
        <div className="mt-24">
          {resultado.tipo === "erro" ? (
            <EstadoErro />
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno="/admin/produtos" />
          )}
        </div>
      </main>
    );
  }

  return (
    <main id="conteudo-admin">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Produtos</h1>
          <p className="t-small muted mt-8">
            Lista completa, incluindo rascunhos. {resultado.data.total}{" "}
            {resultado.data.total === 1 ? "produto" : "produtos"}.
          </p>
        </div>
        <BotaoLink href="/admin/produtos/novo" variante="primario" tamanho="sm" icone="mais">
          Novo produto
        </BotaoLink>
      </div>

      {resultado.data.itens.length ? (
        <>
          <Tabela legenda="Produtos cadastrados, inclusive rascunhos.">
            <thead>
              <tr>
                <th scope="col">Título</th>
                <th scope="col">Categoria</th>
                <th scope="col">Estado</th>
                <th scope="col">Publicado em</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {resultado.data.itens.map((produto) => (
                <tr key={produto.id}>
                  <td>
                    <span className="t-small" style={{ fontWeight: 600 }}>
                      {produto.titulo}
                    </span>
                    <br />
                    <span className="mono subtle">{produto.slug}</span>
                  </td>
                  <td className="t-small">{produto.categoria.nome}</td>
                  <td>
                    <Selo tom={produto.estado === "publicado" ? "sucesso" : "neutra"}>
                      {produto.estado}
                    </Selo>
                  </td>
                  <td className="t-small muted">
                    {produto.publicadoEm ? (
                      <time dateTime={produto.publicadoEm}>{data(produto.publicadoEm)}</time>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td>
                    <div className="linha" style={{ gap: "var(--space-4)" }}>
                      <Link
                        href={`/admin/produtos/${produto.id}`}
                        className="btn btn-fantasma btn-sm"
                      >
                        <Icone nome="editar" size={14} /> Editar
                      </Link>
                      {produto.estado === "publicado" ? (
                        <Link href={produto.url} className="btn btn-fantasma btn-sm">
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
            base="/admin/produtos"
            pagina={resultado.data.pagina}
            total={resultado.data.total}
          />
        </>
      ) : (
        <Vazio
          icone="caixa"
          titulo="Nenhum produto cadastrado"
          acao={
            <BotaoLink href="/admin/produtos/novo" variante="primario" tamanho="sm">
              Cadastrar primeiro produto
            </BotaoLink>
          }
        />
      )}
    </main>
  );
}
