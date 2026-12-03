import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { AvisoOferta } from "@/components/aviso-oferta";
import { FavoritoToggle } from "@/components/favorito-toggle";
import { HistoricoPreco } from "@/components/historico-preco";
import { Icone } from "@/components/icones";
import {
  BotaoExterno,
  BotaoLink,
  Card,
  EstadoErro,
  Selo,
  Vazio,
} from "@/components/ui";
import { db, schema } from "@/db";
import { tentar } from "@/lib/acesso";
import { data, dataHora, moeda, rotuloCondicao } from "@/lib/formato";
import { obterProduto } from "@/modules/catalogo";
import { erroContrato, urlHttps } from "@/modules/contratos";
import { exigirAcesso, usuarioAtual } from "@/modules/identidade";

type Params = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string | undefined {
  if (Array.isArray(valor)) return valor[0];
  return valor;
}

function urlProduto(
  slug: string,
  opcoes: { variante?: string; oferta?: string; periodo?: number },
): string {
  const params = new URLSearchParams();
  if (opcoes.variante) params.set("variante", opcoes.variante);
  if (opcoes.oferta) params.set("oferta", opcoes.oferta);
  if (opcoes.periodo) params.set("periodo", String(opcoes.periodo));
  const query = params.toString();
  return `/produtos/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const resultado = await tentar(() => obterProduto(slug));
  if (!resultado.ok) {
    if (resultado.status === 404) notFound();
    return { title: "Produto" };
  }
  const produto = resultado.data.produto;
  return {
    title: produto.titulo,
    description: produto.recomendacao,
    openGraph: {
      title: produto.titulo,
      description: produto.recomendacao,
      images: produto.imagemUrl ? [produto.imagemUrl] : undefined,
    },
  };
}

const tomEstado = {
  ativa: "sucesso",
  em_revisao: "aviso",
  encerrada: "perigo",
  rascunho: "neutra",
} as const;

export default async function ProdutoPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Busca;
}) {
  const { slug } = await params;
  const busca = await searchParams;
  const variante = primeiro(busca.variante);
  const oferta = primeiro(busca.oferta);
  const periodoRaw = busca.periodo;
  const periodoValor = Array.isArray(periodoRaw)
    ? periodoRaw.length === 1
      ? periodoRaw[0]
      : undefined
    : periodoRaw;
  const periodoInvalido = Array.isArray(periodoRaw)
    ? periodoRaw.length !== 1 ||
      (periodoValor !== "30" && periodoValor !== "90")
    : periodoValor !== undefined &&
      periodoValor !== "30" &&
      periodoValor !== "90";
  const periodo = periodoValor === "90" ? 90 : 30;

  if (periodoInvalido) {
    return (
      <main id="conteudo" className="container pagina">
        <EstadoErro
          titulo="Período inválido"
          mensagem="O período do histórico aceita apenas 30 ou 90 dias. A variante e a oferta selecionadas foram preservadas."
          acao={
            <div className="linha">
              <BotaoLink
                href={urlProduto(slug, { variante, oferta, periodo: 30 })}
                variante="secundario"
                tamanho="sm"
              >
                Ver 30 dias
              </BotaoLink>
              <BotaoLink
                href={urlProduto(slug, { variante, oferta, periodo: 90 })}
                variante="secundario"
                tamanho="sm"
              >
                Ver 90 dias
              </BotaoLink>
            </div>
          }
        />
      </main>
    );
  }

  const resultado = await tentar(() =>
    obterProduto(slug, variante, oferta, periodo),
  );

  if (!resultado.ok) {
    if (resultado.status === 404) notFound();
    if (resultado.status === 422) {
      return (
        <main id="conteudo" className="container pagina">
          <EstadoErro
            titulo="Combinação de variante e oferta inválida"
            mensagem="Os identificadores informados não correspondem. Escolha novamente na página do produto."
            acao={
              <BotaoLink
                href={`/produtos/${encodeURIComponent(slug)}`}
                variante="secundario"
                tamanho="sm"
              >
                Abrir produto sem seleção
              </BotaoLink>
            }
          />
        </main>
      );
    }
    return (
      <main id="conteudo" className="container pagina">
        <EstadoErro
          titulo="Não foi possível carregar o produto"
          acao={
            <BotaoLink
              href={`/produtos/${encodeURIComponent(slug)}`}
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

  const { produto, variantes, ofertas, selecao, historico } = resultado.data;
  const varianteSel = variantes.find((item) => item.id === selecao.varianteId);
  const ofertaSel = ofertas.find((item) => item.id === selecao.ofertaId);
  const ofertasDaVariante = ofertas.filter(
    (item) => item.varianteId === selecao.varianteId,
  );
  const ultimoPonto = historico?.pontos.at(-1);
  const menor = historico?.menorCentavos ?? null;

  function href(opcoes: {
    varianteId?: string | null;
    ofertaId?: string | null;
    periodo?: number;
  }) {
    const params = new URLSearchParams();
    // null explicito = "nenhuma oferta"; undefined = manter a selecao atual.
    const v =
      opcoes.varianteId !== undefined ? opcoes.varianteId : selecao.varianteId;
    const o =
      opcoes.ofertaId !== undefined ? opcoes.ofertaId : selecao.ofertaId;
    const p = opcoes.periodo ?? periodo;
    if (v) params.set("variante", v);
    if (o) params.set("oferta", o);
    // Links de período sempre explicitam 30/90; demais links preservam o
    // período atual e omitem apenas o padrão (30).
    if (opcoes.periodo !== undefined || p !== 30) {
      params.set("periodo", String(p));
    }
    const query = params.toString();
    return `/produtos/${produto.slug}${query ? `?${query}` : ""}`;
  }

  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;
  let sessao: { id: string; nome: string } | null = null;
  let falhaSessao = false;
  try {
    sessao = await usuarioAtual();
  } catch {
    falhaSessao = true;
  }
  let estadoMembro: "membro" | "deslogado" | "fora" | "indisponivel" =
    falhaSessao ? "indisponivel" : "deslogado";
  let usuarioMembro: { id: string; nome: string } | null = null;
  if (!falhaSessao && sessao) {
    try {
      const acesso = await exigirAcesso("M");
      if (acesso) {
        estadoMembro = "membro";
        usuarioMembro = acesso;
      }
    } catch (error) {
      const codigo = erroContrato(error).status;
      estadoMembro =
        codigo === 401 ? "deslogado" : codigo === 403 ? "fora" : "indisponivel";
    }
  }
  let favorito: boolean | null = null;
  if (usuarioMembro) {
    try {
      const [registro] = await db
        .select({ produtoId: schema.favorites.productId })
        .from(schema.favorites)
        .where(
          and(
            eq(schema.favorites.userId, usuarioMembro.id),
            eq(schema.favorites.productId, produto.id),
          ),
        )
        .limit(1);
      favorito = Boolean(registro);
    } catch {
      favorito = null;
    }
  }

  const podeComprar = Boolean(ofertaSel?.urlSaida);

  return (
    <main id="conteudo" className="container pagina">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/">Início</Link>
        <span aria-hidden="true">/</span>
        <Link href="/produtos">Produtos</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/produtos?categoria=${produto.categoria.slug}`}>
          {produto.categoria.nome}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{produto.titulo}</span>
      </nav>

      <header className="produto-titulo">
        <span className="t-caption subtle">{produto.categoria.nome}</span>
        <h1 className="t-display mt-8">{produto.titulo}</h1>
      </header>

      <div className="produto-grid">
        <div className={produto.imagemUrl ? "produto-midia" : "produto-midia produto-midia-vazia"}>
          {produto.imagemUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={produto.imagemUrl} alt={`Imagem de ${produto.titulo}`} />
          ) : (
            <span className="pilha" style={{ alignItems: "center", gap: "var(--space-8)" }}>
              <Icone nome="caixa" size={40} />
              <span className="t-caption">Imagem não cadastrada</span>
            </span>
          )}
        </div>

        <aside className="produto-aside" aria-label="Ofertas e compra">
          <div className="card">
            <div className="linha" style={{ justifyContent: "space-between" }}>
              <span className="t-caption muted">Último preço observado</span>
              {ofertaSel ? (
                <Selo tom={tomEstado[ofertaSel.estado]}>
                  {ofertaSel.estado === "ativa"
                    ? "Oferta ativa"
                    : ofertaSel.estado === "em_revisao"
                      ? "Em revisão"
                      : ofertaSel.estado === "encerrada"
                        ? "Encerrada"
                        : "Rascunho"}
                </Selo>
              ) : null}
            </div>
            <p className="preco-heroi mt-8">
              {ultimoPonto
                ? moeda(ultimoPonto.centavos)
                : "Consulte na loja"}
            </p>
            <p className="t-caption subtle">
              {ultimoPonto
                ? `${rotuloCondicao(historico?.condicao)} · verificado em ${data(ultimoPonto.observadoEm)}`
                : "Sem observação de preço autorizada para esta oferta."}
            </p>
            {menor !== null && menor !== ultimoPonto?.centavos ? (
              <p className="t-caption muted mt-8">
                Menor preço no período: <span className="mono">{moeda(menor)}</span>
              </p>
            ) : null}

            <div className="mt-16">
              {podeComprar && ofertaSel ? (
                <>
                  <BotaoExterno
                    href={ofertaSel.urlSaida!}
                    variante="primario"
                    bloco
                    icone="externo"
                    target="_blank"
                    rel="nofollow sponsored noopener"
                    className="cta-principal"
                    aria-label={`Ver na loja ${ofertaSel.loja.nome} — abre em nova aba`}
                  >
                    Ver na loja
                  </BotaoExterno>
                  <p className="selo-afiliado mt-8">
                    <Icone nome="link" size={12} />
                    link de afiliado · {ofertaSel.rotuloAfiliado}
                  </p>
                </>
              ) : (
                <Vazio
                  icone="loja"
                  titulo={
                    ofertaSel?.estado === "em_revisao"
                      ? "Oferta em revisão"
                      : ofertaSel?.estado === "encerrada"
                        ? "Oferta encerrada"
                        : "Sem ofertas ativas agora"
                  }
                >
                  {ofertaSel?.estado === "em_revisao"
                    ? "A compra está suspensa enquanto a oferta é verificada. O histórico permanece disponível."
                    : ofertaSel?.estado === "encerrada"
                      ? "O botão de compra foi removido. Veja outras ofertas ativas ou volte ao catálogo."
                      : "Acompanhe o histórico abaixo ou explore produtos parecidos."}
                </Vazio>
              )}
            </div>
          </div>

          {variantes.length ? (
            <div>
              <h2 className="t-caption muted" id="rotulo-variante">
                Variante
              </h2>
              <div
                className="seg mt-8"
                role="group"
                aria-labelledby="rotulo-variante"
              >
                {variantes.map((item) => (
                  <Link
                    key={item.id}
                    href={href({ varianteId: item.id, ofertaId: null })}
                    className="seg-item"
                    aria-current={
                      item.id === selecao.varianteId ? "true" : undefined
                    }
                  >
                    {item.nome}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <h2 className="t-caption muted">Ofertas desta variante</h2>
            {ofertasDaVariante.length ? (
              <ul className="lista-ofertas mt-8" aria-label="Ofertas">
                {ofertasDaVariante.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={href({ varianteId: selecao.varianteId, ofertaId: item.id })}
                      className="oferta-item"
                      data-selecionada={
                        item.id === selecao.ofertaId ? "true" : "false"
                      }
                      aria-current={
                        item.id === selecao.ofertaId ? "true" : undefined
                      }
                    >
                      <span className="oferta-item-topo">
                        <span className="t-small" style={{ fontWeight: 600 }}>
                          {item.loja.nome}
                        </span>
                        <Selo tom={tomEstado[item.estado]}>
                          {item.estado === "ativa"
                            ? "Ativa"
                            : item.estado === "em_revisao"
                              ? "Em revisão"
                              : "Encerrada"}
                        </Selo>
                      </span>
                      <span className="t-caption subtle">
                        {item.id === selecao.ofertaId
                          ? "selecionada"
                          : "selecionar oferta"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-small muted mt-8">
                Nenhuma oferta visível para esta variante.
              </p>
            )}
          </div>

          {historico ? null : null}

          {estadoMembro === "membro" && usuarioMembro ? (
            <div className="pilha" style={{ gap: "var(--space-8)" }}>
              <div className="linha">
                {favorito === null ? null : (
                  <FavoritoToggle produtoId={produto.id} inicial={favorito} />
                )}
                {ofertaSel ? <AvisoOferta ofertaId={ofertaSel.id} /> : null}
              </div>
              {favorito === null ? (
                <p className="t-caption subtle" role="status">
                  Não foi possível carregar seu favorito agora.{" "}
                  <Link href={href({})} className="link">
                    Tentar de novo
                  </Link>
                  .
                </p>
              ) : (
                <p className="t-caption subtle">
                  Vínculo confirmado como {usuarioMembro.nome}.
                </p>
              )}
            </div>
          ) : estadoMembro === "fora" ? (
            <div className="estado-aviso" role="status">
              <Icone nome="info" size={16} />
              <p className="t-small">
                Sua conta não está confirmada no servidor do Buteco.{" "}
                {conviteUrl ? (
                  <a
                    href={conviteUrl}
                    className="link"
                    target="_blank"
                    rel="noopener"
                  >
                    Abrir convite
                  </a>
                ) : (
                  "Fale com a moderação para entrar na comunidade."
                )}{" "}
                Você continua vendo o catálogo.
              </p>
            </div>
          ) : estadoMembro === "indisponivel" ? (
            <p className="t-caption subtle" role="status">
              Não foi possível confirmar seu vínculo agora. Favoritos e avisos
              ficam indisponíveis até o Discord responder; o catálogo continua
              aberto.
            </p>
          ) : (
            <p className="t-caption subtle">
              <Link
                href={`/entrar?retorno=${encodeURIComponent(href({}))}`}
                className="link"
              >
                Entre com Discord
              </Link>{" "}
              para salvar favoritos e avisar sobre ofertas.
            </p>
          )}
        </aside>

        <div className="pilha produto-detalhes">
          <Card>
            <h2 className="t-heading">Por que recomendamos</h2>
            <p className="t-small muted mt-8">{produto.recomendacao}</p>
          </Card>

          <Card>
            <h2 className="t-heading">Pontos a conferir</h2>
            <ul className="pontos-conferir t-small">
              <li>
                Confirme preço, frete e cupons diretamente na loja antes de
                comprar. O valor final é sempre o da loja.
              </li>
              <li>
                Este é um link de afiliado: podemos receber comissão sem custo
                extra para você.
              </li>
              {varianteSel ? (
                <li>
                  Variante selecionada: <strong>{varianteSel.nome}</strong>
                  {Object.entries(varianteSel.atributos).length ? (
                    <>
                      {" "}
                      (
                      {Object.entries(varianteSel.atributos)
                        .map(([chave, valor]) => `${chave}: ${valor}`)
                        .join("; ")}
                      )
                    </>
                  ) : null}
                  .
                </li>
              ) : null}
              <li>
                O histórico pode estar desatualizado; leia a data da última
                verificação antes de comparar.
              </li>
            </ul>
          </Card>
        </div>
      </div>

      {historico ? (
        <HistoricoPreco
          historico={{
            estado: historico.estado,
            pontos: historico.pontos,
            menorCentavos: historico.menorCentavos,
            ultimaVerificacao: historico.ultimaVerificacao,
            lacunas: historico.lacunas,
            moeda: historico.moeda,
            condicao: historico.condicao,
            periodo: historico.periodo,
          }}
          links={{ 30: href({ periodo: 30 }), 90: href({ periodo: 90 }) }}
        />
      ) : (
        <section className="card historico-card">
          <h2 className="t-title">Histórico de preço</h2>
          <p className="t-small muted mt-8">
            Nenhuma oferta visível selecionada para exibir histórico.
          </p>
        </section>
      )}

      <section className="secao">
        <div className="cabecalho-secao">
          <h2 className="t-title">Continue explorando</h2>
          <Link href={`/produtos?categoria=${produto.categoria.slug}`} className="t-small link">
            Ver mais em {produto.categoria.nome}
          </Link>
        </div>
        <Card>
          <p className="t-small muted">
            Achados recentes e guias relacionados ajudam a comparar alternativas
            antes de decidir.{" "}
            <Link href="/guias" className="link">
              Ver guias
            </Link>
            .
          </p>
        </Card>
      </section>

      {historico?.ultimaVerificacao ? (
        <p className="t-caption subtle mt-16">
          Última verificação desta oferta:{" "}
          <time dateTime={historico.ultimaVerificacao}>
            {dataHora(historico.ultimaVerificacao)}
          </time>
          .
        </p>
      ) : null}
    </main>
  );
}
