import Link from "next/link";

import { Icone } from "./icones";
import { Selo } from "./ui";
import type { ProdutoPublico } from "@/modules/catalogo";

export function CartaoProduto({ produto }: { produto: ProdutoPublico }) {
  return (
    <article className="card card-link">
      <div className="card-topo">
        <span className="t-caption subtle">{produto.categoria.nome}</span>
      </div>
      <div className="card-imagem">
        {produto.imagemUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={produto.imagemUrl}
            alt={`Imagem de ${produto.titulo}`}
            loading="lazy"
          />
        ) : (
          <Icone nome="caixa" size={32} />
        )}
      </div>
      <h3 className="card-titulo">
        <Link href={produto.url} className="card-esticado">
          {produto.titulo}
        </Link>
      </h3>
      <p className="card-texto mt-8">{produto.recomendacao}</p>
      <div className="card-rodape">
        <Selo icone="loja">Ver ofertas</Selo>
        <span className="t-caption subtle" aria-hidden="true">
          <Icone nome="direita" size={14} />
        </span>
      </div>
    </article>
  );
}

export function MiniProduto({ produto }: { produto: ProdutoPublico }) {
  return (
    <Link href={produto.url} className="mini-produto">
      <span className="mini-produto-icone">
        <Icone nome="caixa" size={18} />
      </span>
      <span className="pilha" style={{ gap: 2, minWidth: 0 }}>
        <span className="t-small" style={{ fontWeight: 600 }}>
          {produto.titulo}
        </span>
        <span className="t-caption subtle">{produto.categoria.nome}</span>
      </span>
    </Link>
  );
}
