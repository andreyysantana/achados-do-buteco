import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { MiniProduto } from "@/components/cartao-produto";
import { Icone } from "@/components/icones";
import { BotaoLink, Card, EstadoErro, Selo, Vazio } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { data } from "@/lib/formato";
import { obterGuia } from "@/modules/guias";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const resultado = await tentar(() => obterGuia(slug));
  if (!resultado.ok) {
    if (resultado.status === 404) notFound();
    return { title: "Guia" };
  }
  return {
    title: resultado.data.titulo,
    description: resultado.data.resumo,
  };
}

function paragrafos(conteudo: string): string[] {
  return conteudo
    .split(/\n{2,}/)
    .map((parte) => parte.trim())
    .filter(Boolean);
}

export default async function GuiaPage({ params }: { params: Params }) {
  const { slug } = await params;
  const resultado = await tentar(() => obterGuia(slug));

  if (!resultado.ok) {
    if (resultado.status === 404) notFound();
    return (
      <main id="conteudo" className="container pagina">
        <EstadoErro
          titulo="Não foi possível carregar o guia"
          acao={
            <BotaoLink
              href={`/guias/${encodeURIComponent(slug)}`}
              variante="secundario"
              tamanho="sm"
            >
              Tentar de novo
            </BotaoLink>
          }
        />
      </main>
    );
  }

  const guia = resultado.data;

  return (
    <main id="conteudo" className="container pagina">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/">Início</Link>
        <span aria-hidden="true">/</span>
        <Link href="/guias">Guias</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{guia.titulo}</span>
      </nav>

      <div className="guia-layout">
        <article>
          <header className="pilha guia-topo" style={{ gap: "var(--space-12)" }}>
            {guia.destaque ? (
              <Selo tom="marca" icone="brilho">
                Guia em destaque
              </Selo>
            ) : (
              <Selo icone="grafico">Guia</Selo>
            )}
            <h1 className="t-display">{guia.titulo}</h1>
            <p className="t-small muted" style={{ maxWidth: "65ch" }}>
              {guia.resumo}
            </p>
            <p className="t-caption subtle">
              Atualizado em{" "}
              <time dateTime={guia.publicadoEm ?? undefined}>
                {data(guia.publicadoEm)}
              </time>
            </p>
          </header>

          <div className="prosa mt-24">
            {paragrafos(guia.conteudo).map((paragrafo, indice) => (
              <p key={indice}>{paragrafo}</p>
            ))}
            <p className="t-caption subtle">
              <Icone nome="link" size={12} /> Este guia contém links de afiliado.
              A comissão não altera a ordem nem a recomendação editorial.
            </p>
          </div>
        </article>

        <aside className="guia-sumario" aria-label="Neste guia">
          <Card>
            <h2 className="t-caption muted">Neste guia</h2>
            <nav className="mt-8" aria-label="Produtos recomendados">
              <a href="#produtos-do-guia">Produtos recomendados</a>
              <a href="#sobre">Sobre as recomendações</a>
            </nav>
          </Card>
        </aside>
      </div>

      <section className="secao" id="produtos-do-guia" aria-labelledby="titulo-produtos-guia">
        <div className="cabecalho-secao">
          <h2 id="titulo-produtos-guia" className="t-title">
            Produtos deste guia
          </h2>
          <span className="t-caption subtle">
            {guia.produtos.length}{" "}
            {guia.produtos.length === 1 ? "produto" : "produtos"}
          </span>
        </div>
        {guia.produtos.length ? (
          <ul className="lista-produtos-guia">
            {guia.produtos.map((item) => (
              <li key={item.produto.id}>
                <MiniProduto produto={item.produto} />
                {item.nota ? (
                  <p className="t-caption muted mt-8">{item.nota}</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <Vazio icone="caixa" titulo="Este guia ainda não tem produtos publicados">
            Volte em breve ou explore o catálogo completo.
          </Vazio>
        )}
      </section>

      <section className="secao" id="sobre">
        <Card>
          <h2 className="t-heading">Sobre as recomendações</h2>
          <p className="t-small muted mt-8">
            Preços e disponibilidade mudam. Confira sempre a loja antes de comprar
            e use o histórico apenas como referência de variação, não como garantia
            de preço atual.
          </p>
          <div className="linha mt-16">
            <BotaoLink href="/produtos" variante="secundario" tamanho="sm">
              Explorar catálogo
            </BotaoLink>
            <BotaoLink href="/guias" variante="fantasma" tamanho="sm">
              Todos os guias
            </BotaoLink>
          </div>
        </Card>
      </section>
    </main>
  );
}
