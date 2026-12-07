import Link from "next/link";

import { Card } from "@/components/ui";
import { moeda } from "@/lib/formato";
import type { ResultadoMontagem } from "@/modules/montagem";
import { ofertasDisponiveis } from "@/modules/montagem/ofertas";

import { AbrirOfertas, CopiarLink } from "./acoes";

export function MontagemResumo({
  resultado,
}: {
  resultado: ResultadoMontagem;
}) {
  const { slots, selecionados, totalCentavos, faltando } = resultado;
  const escolhidos = slots.filter((slot) => slot.escolhido);
  const quantidadeOfertas = ofertasDisponiveis(selecionados).length;
  const rotuloPorChave = new Map(slots.map((slot) => [slot.chave, slot.rotulo]));

  return (
    <Card as="section" className="montagem-resumo">
      <div className="linha" style={{ justifyContent: "space-between" }}>
        <h2 className="t-heading">Resumo da montagem</h2>
        <span className="t-caption subtle">
          {escolhidos.length}/{slots.length} peças
        </span>
      </div>

      {escolhidos.length ? (
        <ul className="montagem-resumo-lista mt-12">
          {escolhidos.map((slot) => {
            const preco = slot.escolhido?.melhorOferta?.precoAtualCentavos ?? null;
            return (
              <li key={slot.chave} className="montagem-resumo-item">
                <span className="pilha" style={{ gap: 2, minWidth: 0 }}>
                  <span className="t-caption subtle">{slot.rotulo}</span>
                  <span className="t-small" style={{ fontWeight: 600 }}>
                    {slot.escolhido?.titulo}
                  </span>
                  {slot.escolhido?.melhorOferta?.loja ? (
                    <span className="t-caption subtle">
                      em {slot.escolhido.melhorOferta.loja.nome}
                    </span>
                  ) : null}
                </span>
                <span className="montagem-resumo-preco">
                  {preco !== null ? moeda(preco) : "—"}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="t-small muted mt-12">
          Escolha as peças para montar seu PC. O total aparece aqui.
        </p>
      )}

      <div className="montagem-total mt-16">
        <span className="t-small muted">Total estimado</span>
        <span className="preco-heroi">{moeda(totalCentavos)}</span>
      </div>

      {faltando.length ? (
        <p className="t-caption subtle mt-8" role="status">
          Faltando: {faltando.map((chave) => rotuloPorChave.get(chave) ?? chave).join(", ")}
        </p>
      ) : escolhidos.length ? (
        <p className="t-caption subtle mt-8">Todas as peças foram escolhidas.</p>
      ) : null}

      <div className="pilha mt-16" style={{ gap: "var(--space-8)" }}>
        <AbrirOfertas selecionados={selecionados} quantidade={quantidadeOfertas} />
        <CopiarLink />
      </div>

      <p className="t-caption subtle mt-12">
        Preços conferidos pelo Buteco. Confirme a oferta na loja antes de comprar.{" "}
        <Link href="/produtos" className="link">
          Ver catálogo
        </Link>
        .
      </p>
    </Card>
  );
}
