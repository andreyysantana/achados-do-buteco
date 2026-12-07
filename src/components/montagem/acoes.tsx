"use client";

import { useState } from "react";

import { Botao } from "@/components/ui";
import type { ChaveSlot } from "@/modules/montagem";
import { ofertasDisponiveis } from "@/modules/montagem/ofertas";
import type { ProdutoCard } from "@/modules/catalogo";

function urlsOfertas(selecionados: Partial<Record<ChaveSlot, ProdutoCard>>): string[] {
  return ofertasDisponiveis(selecionados)
    .map((card) => `/api/ofertas/${card.melhorOferta!.id}/saida`);
}

export function AbrirOfertas({
  selecionados,
  quantidade,
}: {
  selecionados: Partial<Record<ChaveSlot, ProdutoCard>>;
  quantidade: number;
}) {
  function abrir() {
    for (const url of urlsOfertas(selecionados)) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <Botao
      variante="primario"
      bloco
      icone="externo"
      onClick={abrir}
      disabled={quantidade === 0}
      aria-label={
        quantidade === 0
          ? "Nenhuma oferta disponível para abrir"
          : `Abrir ${quantidade} ${quantidade === 1 ? "oferta" : "ofertas"} em novas abas`
      }
    >
      {quantidade === 0
        ? "Nenhuma oferta disponível"
        : `Abrir todas as ofertas (${quantidade})`}
    </Botao>
  );
}

export function CopiarLink() {
  const [estado, setEstado] = useState<"idle" | "copiado" | "erro">("idle");

  async function copiar() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setEstado("copiado");
      window.setTimeout(() => setEstado("idle"), 2000);
    } catch {
      setEstado("erro");
      window.setTimeout(() => setEstado("idle"), 2500);
    }
  }

  return (
    <div className="montagem-copiar">
      <Botao
        variante="secundario"
        bloco
        icone={estado === "copiado" ? "check" : "link"}
        onClick={copiar}
        aria-label="Copiar link da montagem"
      >
        {estado === "copiado"
          ? "Link copiado"
          : estado === "erro"
            ? "Não foi possível copiar"
            : "Copiar link"}
      </Botao>
      <span className="sr-only" aria-live="polite" role="status">
        {estado === "copiado"
          ? "Link da montagem copiado para a área de transferência."
          : estado === "erro"
            ? "Não foi possível copiar o link."
            : ""}
      </span>
    </div>
  );
}
