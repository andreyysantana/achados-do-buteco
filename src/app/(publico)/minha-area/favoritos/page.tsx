import Link from "next/link";

import { CartaoProduto } from "@/components/cartao-produto";
import { RemoverFavorito } from "@/components/remover-favorito";
import {
  BotaoLink,
  EstadoAcesso,
  EstadoErro,
  Paginacao,
  Vazio,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { urlHttps } from "@/modules/contratos";
import { listarFavoritos } from "@/modules/membros";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

export const metadata = { title: "Favoritos" };

export default async function FavoritosPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const resultado = await tentar(() => listarFavoritos({ pagina }));
  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;

  return (
    <main id="conteudo" className="container pagina">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/minha-area">Minha área</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Favoritos</span>
      </nav>
      <h1 className="t-display">Favoritos</h1>

      <nav className="tabs mt-24" aria-label="Seções da minha área">
        <Link href="/minha-area" className="tab">
          Visão geral
        </Link>
        <Link href="/minha-area/favoritos" className="tab" aria-current="page">
          Favoritos
        </Link>
        <Link href="/minha-area/sugestoes" className="tab">
          Sugestões
        </Link>
        <Link href="/minha-area/alertas" className="tab">
          Alertas
        </Link>
      </nav>

      {!resultado.ok ? (
        resultado.tipo === "erro" ? (
          <EstadoErro
            acao={
              <BotaoLink href="/minha-area/favoritos" variante="secundario" tamanho="sm">
                Tentar de novo
              </BotaoLink>
            }
          />
        ) : (
          <EstadoAcesso
            tipo={resultado.tipo}
            retorno="/minha-area/favoritos"
            conviteUrl={conviteUrl}
          />
        )
      ) : resultado.data.itens.length ? (
        <>
          <p className="contagem-resultados mt-16" aria-live="polite">
            {resultado.data.total}{" "}
            {resultado.data.total === 1 ? "produto salvo" : "produtos salvos"}
          </p>
          <ul className="grid-produtos mt-16">
            {resultado.data.itens.map((produto) => (
              <li key={produto.id} className="pilha" style={{ gap: "var(--space-8)" }}>
                <CartaoProduto produto={produto} />
                <RemoverFavorito produtoId={produto.id} titulo={produto.titulo} />
              </li>
            ))}
          </ul>
          <Paginacao
            base="/minha-area/favoritos"
            pagina={resultado.data.pagina}
            total={resultado.data.total}
          />
        </>
      ) : (
        <div className="mt-24">
          <Vazio
            icone="coracao"
            titulo="Você ainda não salvou nenhum achado"
            acao={
              <BotaoLink href="/produtos" variante="primario" tamanho="sm">
                Explorar produtos
              </BotaoLink>
            }
          >
            Use o botão “Salvar” na página de um produto para encontrá-lo aqui.
          </Vazio>
        </div>
      )}
    </main>
  );
}
