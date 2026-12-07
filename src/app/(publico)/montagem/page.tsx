import Link from "next/link";

import { Icone } from "@/components/icones";
import { MontagemBoard } from "@/components/montagem/board";
import { MontagemDicas } from "@/components/montagem/dicas";
import { MontagemResumo } from "@/components/montagem/resumo";
import { BotaoLink, EstadoErro, Vazio } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { lerSelecaoMontagem, montarMontagem } from "@/modules/montagem";

type Params = Promise<Record<string, string | string[] | undefined>>;

export const metadata = {
  title: "Montagem de PC",
  description:
    "Monte seu PC escolhendo uma peça por slot, veja o melhor preço conferido de cada componente e o total na hora.",
};

export default async function MontagemPage({
  searchParams,
}: {
  searchParams: Params;
}) {
  const bruto = await searchParams;
  const selecao = lerSelecaoMontagem(bruto);

  const resultado = await tentar(() => montarMontagem(selecao));

  return (
    <main id="conteudo" className="container pagina">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Monte seu PC</h1>
          <p className="t-small muted mt-8">
            Escolha uma peça por slot e veja o melhor preço conferido de cada
            componente. A seleção fica na URL, pronta para compartilhar.
          </p>
        </div>
        <BotaoLink href="/produtos" variante="fantasma" tamanho="sm" icone="caixa">
          Ver catálogo
        </BotaoLink>
      </div>

      {!resultado.ok ? (
        <EstadoErro
          titulo="Não foi possível carregar a montagem"
          mensagem="Tente novamente em instantes. O catálogo continua disponível."
          acao={
            <BotaoLink href="/montagem" variante="secundario" tamanho="sm">
              Tentar de novo
            </BotaoLink>
          }
        />
      ) : resultado.data.slots.every((slot) => slot.opcoes.length === 0) ? (
        <Vazio icone="caixa" titulo="A montagem ainda está vazia">
          Assim que a curadoria publicar peças nas categorias de montagem, elas
          aparecem aqui.{" "}
          <Link href="/produtos" className="link">
            Explorar o catálogo
          </Link>
          .
        </Vazio>
      ) : (
        <div className="montagem-layout">
          <div className="montagem-principal">
            <MontagemBoard
              slots={resultado.data.slots}
              selecao={selecao}
            />
          </div>

          <aside className="montagem-painel" aria-label="Resumo e dicas">
            <MontagemResumo resultado={resultado.data} />
            <MontagemDicas />
          </aside>
        </div>
      )}

      <p className="t-caption subtle mt-16">
        <Icone nome="info" size={12} /> Links de oferta levam à loja em nova aba
        e podem gerar comissão ao Buteco, sem custo extra para você.
      </p>
    </main>
  );
}
