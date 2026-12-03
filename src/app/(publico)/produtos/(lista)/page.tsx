import { eq } from "drizzle-orm";
import Link from "next/link";

import { CartaoProduto } from "@/components/cartao-produto";
import { FiltrosProdutos } from "@/components/filtros-produtos";
import { Icone } from "@/components/icones";
import {
  BotaoLink,
  EstadoErro,
  Paginacao,
  Vazio,
} from "@/components/ui";
import { db, schema } from "@/db";
import { tentar } from "@/lib/acesso";
import { home, listarProdutos } from "@/modules/catalogo";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

export const metadata = {
  title: "Produtos",
  description:
    "Catálogo de achados recomendados pelo Buteco dos Devs, com busca e filtros por categoria e loja.",
};

export default async function ProdutosPage({
  searchParams,
}: {
  searchParams: Params;
}) {
  const bruto = await searchParams;
  const q = primeiro(bruto.q).trim();
  const categoria = primeiro(bruto.categoria).trim();
  const loja = primeiro(bruto.loja).trim();
  const paginaBruta = primeiro(bruto.pagina);
  const pagina = paginaBruta || "1";
  const temFiltros = Boolean(q || categoria || loja);

  const inicio = await tentar(() => home());
  const categorias = inicio.ok
    ? inicio.data.categorias.map((item) => ({
        slug: item.slug,
        nome: item.nome,
      }))
    : [];
  const lojas = await db
    .select({ slug: schema.stores.identifier, nome: schema.stores.name })
    .from(schema.stores)
    .where(eq(schema.stores.isActive, true))
    .orderBy(schema.stores.name)
    .catch(() => []);

  const resultado = await tentar(() =>
    listarProdutos({
      q: q || undefined,
      categoria: categoria || undefined,
      loja: loja || undefined,
      pagina,
    }),
  );

  const parametrosAtuais = new URLSearchParams();
  if (q) parametrosAtuais.set("q", q);
  if (categoria) parametrosAtuais.set("categoria", categoria);
  if (loja) parametrosAtuais.set("loja", loja);
  if (paginaBruta) parametrosAtuais.set("pagina", paginaBruta);
  const queryAtual = parametrosAtuais.toString();
  const urlComFiltros = `/produtos${queryAtual ? `?${queryAtual}` : ""}`;

  return (
    <main id="conteudo" className="container pagina">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Produtos</h1>
          <p className="t-small muted mt-8">
            Busque por nome ou modelo e filtre por categoria e loja. A seleção fica
            na URL, pronta para compartilhar.
          </p>
        </div>
        <BotaoLink href="/guias" variante="fantasma" tamanho="sm" icone="grafico">
          Ver guias
        </BotaoLink>
      </div>

      {!resultado.ok && resultado.status === 400 ? (
        <div className="estado-aviso" role="alert">
          <Icone nome="alerta" size={18} />
          <p className="t-small">
            Os filtros informados são inválidos.{" "}
            <Link href="/produtos" className="link">
              Limpar filtros
            </Link>
            .
          </p>
        </div>
      ) : null}

      {!resultado.ok && resultado.status !== 400 ? (
        <EstadoErro
          titulo="Não foi possível carregar os produtos"
          mensagem="Tente novamente preservando os filtros atuais."
          acao={
            <BotaoLink href={urlComFiltros} variante="secundario" tamanho="sm">
              Tentar de novo
            </BotaoLink>
          }
        />
      ) : null}

      {resultado.ok ? (
        <>
          <FiltrosProdutos
            categorias={categorias}
            lojas={lojas}
            inicial={{ q, categoria, loja }}
            total={resultado.data.total}
          />

          {resultado.data.itens.length ? (
            <ul className="grid-produtos mt-24">
              {resultado.data.itens.map((produto) => (
                <li key={produto.id}>
                  <CartaoProduto produto={produto} />
                </li>
              ))}
            </ul>
          ) : temFiltros ? (
            <Vazio
              icone="busca"
              titulo="Nada encontrado com esse filtro"
              acao={
                <BotaoLink href="/produtos" variante="secundario" tamanho="sm">
                  Limpar filtros
                </BotaoLink>
              }
            >
              {q
                ? `Não encontramos produtos para “${q}”. Ajuste a busca ou remova filtros.`
                : "Ajuste a categoria ou a loja para ver mais resultados."}
            </Vazio>
          ) : (
            <Vazio icone="caixa" titulo="Ainda não há produtos publicados">
              Assim que a curadoria publicar achados, eles aparecem aqui.
            </Vazio>
          )}

          <Paginacao
            base="/produtos"
            pagina={resultado.data.pagina}
            total={resultado.data.total}
            parametros={{ q, categoria, loja }}
          />
        </>
      ) : null}
    </main>
  );
}
