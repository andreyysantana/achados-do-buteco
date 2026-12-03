"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Dialogo } from "./dialogo";
import { definirFavorito } from "@/modules/membros/actions";

export function RemoverFavorito({
  produtoId,
  titulo,
}: {
  produtoId: string;
  titulo: string;
}) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function remover(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    iniciar(async () => {
      const resultado = await definirFavorito({ produtoId, salvo: false });
      if (resultado.ok) {
        router.refresh();
      } else {
        setErro(
          resultado.error.status === 401
            ? "Sua sessão expirou. Entre novamente."
            : "Não foi possível remover o favorito agora.",
        );
      }
    });
  }

  return (
    <Dialogo
      rotuloGatilho="Remover"
      rotuloAcessivel={`Remover ${titulo} dos favoritos`}
      titulo="Remover dos favoritos"
      descricao={`“${titulo}” sairá da sua lista de favoritos. Você pode salvar de novo a qualquer momento.`}
      variante="fantasma"
      icone="coracao"
    >
      <form onSubmit={remover}>
        <button
          type="submit"
          className="btn btn-destrutivo"
          disabled={pendente}
          aria-busy={pendente}
        >
          {pendente ? "Removendo…" : "Remover dos favoritos"}
        </button>
        {erro ? (
          <p className="field-erro mt-8" role="alert">
            {erro}
          </p>
        ) : null}
      </form>
    </Dialogo>
  );
}
