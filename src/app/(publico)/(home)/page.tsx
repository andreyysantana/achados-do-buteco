import Link from "next/link";

import { CartaoProduto, MiniProduto } from "@/components/cartao-produto";
import { Icone } from "@/components/icones";
import { BotaoLink, EstadoErro, Selo, Vazio } from "@/components/ui";
import { data } from "@/lib/formato";
import { tentar } from "@/lib/acesso";
import { home } from "@/modules/catalogo";
import { obterGuia } from "@/modules/guias";

export default async function HomePage() {
  const resultado = await tentar(() => home());

  if (!resultado.ok) {
    return (
      <main id="conteudo" className="container pagina">
        <EstadoErro
          titulo="Não foi possível carregar o catálogo"
          mensagem="O banco de dados pode estar indisponível no momento."
          acao={
            <BotaoLink href="/" variante="secundario" tamanho="sm">
              Tentar de novo
            </BotaoLink>
          }
        />
      </main>
    );
  }

  const { guiaDestaque, categorias, produtosRecentes } = resultado.data;
  const guia = guiaDestaque
    ? await tentar(() => obterGuia(guiaDestaque.slug))
    : null;
  const produtosDoGuia =
    guia && guia.ok ? guia.data.produtos.slice(0, 3) : [];
  const vazio = !guiaDestaque && produtosRecentes.length === 0;

  return (
    <main id="conteudo" className="container pagina">
      <section className="hero" aria-labelledby="titulo-home">
        <Selo tom="marca" icone="brilho">
          Curadoria do Buteco dos Devs
        </Selo>
        <h1 id="titulo-home">Achados que valem o seu dinheiro</h1>
        <p>
          Recomendações de setup, periféricos e hardware testadas pela comunidade.
          Compare ofertas, confira o histórico e decida com calma.
        </p>
        <form
          className="busca-campo"
          action="/produtos"
          method="get"
          role="search"
        >
          <span className="busca-icone">
            <Icone nome="busca" size={18} />
          </span>
          <label htmlFor="busca-home" className="sr-only">
            Buscar produtos
          </label>
          <input
            id="busca-home"
            name="q"
            type="search"
            className="input"
            placeholder="Nome ou modelo"
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primario">
            Buscar
          </button>
        </form>
        {categorias.length ? (
          <div className="chips" role="group" aria-label="Categorias">
            {categorias.map((categoria) => (
              <Link
                key={categoria.id}
                href={`/produtos?categoria=${categoria.slug}`}
                className="chip"
              >
                {categoria.nome}
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {vazio ? (
        <Vazio icone="caixa" titulo="O catálogo está começando">
          Ainda não há guias ou produtos publicados. Volte em breve.
        </Vazio>
      ) : null}

      {guiaDestaque ? (
        <section className="secao" aria-labelledby="titulo-guia-destaque">
          <div className="cabecalho-secao">
            <h2 id="titulo-guia-destaque" className="t-title">
              Guia em destaque
            </h2>
            <Link href="/guias" className="t-small link">
              Ver todos os guias
            </Link>
          </div>
          <div className="guia-destaque">
            <article className="card guia-destaque-principal">
              <Selo tom="marca" icone="brilho">
                Guia em destaque
              </Selo>
              <h3 className="t-display" style={{ fontSize: 24, lineHeight: "30px" }}>
                {guiaDestaque.titulo}
              </h3>
              <p className="muted t-small">{guiaDestaque.resumo}</p>
              <div className="linha mt-8">
                <span className="t-caption subtle">
                  Publicado em{" "}
                  <time dateTime={guiaDestaque.publicadoEm ?? undefined}>
                    {data(guiaDestaque.publicadoEm)}
                  </time>
                </span>
              </div>
              <div className="linha mt-16">
                <BotaoLink
                  href={guiaDestaque.url}
                  variante="primario"
                  tamanho="sm"
                >
                  Ler guia
                  <Icone nome="direita" size={14} />
                </BotaoLink>
              </div>
            </article>
            <div className="guia-destaque-lateral">
              <span className="t-caption muted">Produtos citados</span>
              {produtosDoGuia.length ? (
                produtosDoGuia.map((item) => (
                  <MiniProduto key={item.produto.id} produto={item.produto} />
                ))
              ) : (
                <p className="t-small muted">Os produtos do guia aparecem aqui.</p>
              )}
            </div>
          </div>
        </section>
      ) : null}

      <section className="secao" aria-labelledby="titulo-recentes">
        <div className="cabecalho-secao">
          <h2 id="titulo-recentes" className="t-title">
            Achados recentes
          </h2>
          <Link href="/produtos" className="t-small link">
            Ver catálogo completo
          </Link>
        </div>
        {produtosRecentes.length ? (
          <ul className="grid-produtos">
            {produtosRecentes.map((produto) => (
              <li key={produto.id}>
                <CartaoProduto produto={produto} />
              </li>
            ))}
          </ul>
        ) : (
          <Vazio icone="caixa" titulo="Ainda não há produtos publicados">
            Assim que a curadoria publicar achados, eles aparecem aqui.
          </Vazio>
        )}
      </section>
    </main>
  );
}
