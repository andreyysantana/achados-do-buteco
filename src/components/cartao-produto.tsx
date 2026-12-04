import Link from "next/link";

import { Icone } from "./icones";
import { Selo } from "./ui";
import { moeda, rotuloCondicao } from "@/lib/formato";
import type { ProdutoCard, ProdutoPublico } from "@/modules/catalogo";

const seloRotulo = {
  menor_preco: { texto: "Menor preço", tom: "sucesso" as const, icone: "estrela" as const },
  encerrada: { texto: "Oferta encerrada", tom: "perigo" as const, icone: "relogio" as const },
};

const estadoRotulo = {
  ativa: "Oferta ativa",
  em_revisao: "Oferta em revisão",
  encerrada: "Sem oferta ativa",
  sem_ofertas: "Sem ofertas",
};

function rotuloEstadoOferta(estado: string): string {
  return estadoRotulo[estado as keyof typeof estadoRotulo] ?? estado;
}

function ehCard(produto: ProdutoPublico | ProdutoCard): produto is ProdutoCard {
  return "melhorOferta" in produto;
}

export function CartaoProduto({ produto }: { produto: ProdutoPublico | ProdutoCard }) {
  const card = ehCard(produto) ? produto : null;
  const oferta = card?.melhorOferta ?? null;
  const preco = oferta?.precoAtualCentavos ?? null;
  const selo = card?.selo ? seloRotulo[card.selo] : null;

  return (
    <article className="card card-link">
      <div className="card-topo">
        <span className="t-caption subtle">{produto.categoria.nome}</span>
        {selo ? (
          <Selo tom={selo.tom} icone={selo.icone}>
            {selo.texto}
          </Selo>
        ) : null}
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
      {preco !== null ? (
        <p className="card-preco mt-8">
          <span className="preco-heroi">{moeda(preco)}</span>
          {oferta?.condicao ? (
            <span className="t-caption subtle"> {rotuloCondicao(oferta.condicao)}</span>
          ) : null}
        </p>
      ) : (
        <p className="card-texto mt-8">{produto.recomendacao}</p>
      )}
      {card ? (
        <p className="t-caption subtle mt-8">
          {preco === null
            ? rotuloEstadoOferta(card.estadoOferta)
            : oferta?.loja
              ? `em ${oferta.loja.nome}`
              : null}
        </p>
      ) : null}
      <div className="card-rodape">
        <Selo icone={preco !== null ? "loja" : "olho"}>
          {preco !== null
            ? "Ver oferta"
            : card?.estadoOferta === "em_revisao"
              ? "Em revisão"
              : "Ver detalhes"}
        </Selo>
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
