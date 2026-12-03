"use client";

import { useState, useTransition } from "react";

import { Icone } from "./icones";
import { definirFavorito } from "@/modules/membros/actions";

export function FavoritoToggle({
  produtoId,
  inicial = false,
}: {
  produtoId: string;
  inicial?: boolean;
}) {
  const [salvo, setSalvo] = useState(inicial);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function alternar() {
    const proximo = !salvo;
    iniciar(async () => {
      const resultado = await definirFavorito({ produtoId, salvo: proximo });
      if (resultado.ok) {
        setSalvo(proximo);
        setMensagem(proximo ? "Salvo nos favoritos." : "Removido dos favoritos.");
      } else {
        setMensagem(
          resultado.error.status === 401
            ? "Entre com Discord para salvar favoritos."
            : resultado.error.status === 403
              ? "Sua conta não está confirmada na comunidade."
              : "Não foi possível atualizar o favorito.",
        );
      }
    });
  }

  return (
    <div>
      <button
        type="button"
        className="btn btn-secundario btn-sm"
        aria-pressed={salvo}
        aria-busy={pendente}
        disabled={pendente}
        onClick={alternar}
      >
        <Icone nome="coracao" size={14} />
        {salvo ? "Salvo" : "Salvar"}
      </button>
      <span aria-live="polite" className="sr-only">
        {mensagem}
      </span>
      {mensagem ? (
        <p className="t-caption subtle mt-8" role="status">
          {mensagem}
        </p>
      ) : null}
    </div>
  );
}
