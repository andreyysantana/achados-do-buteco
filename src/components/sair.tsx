"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties } from "react";

import { Icone } from "./icones";

export function Sair({
  className = "btn btn-secundario btn-sm",
  containerClassName,
  style,
  rotulo = "Sair",
  rotuloAcessivel = "Sair da conta",
  icone = false,
}: {
  className?: string;
  containerClassName?: string;
  style?: CSSProperties;
  rotulo?: string;
  rotuloAcessivel?: string;
  icone?: boolean;
}) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function sair() {
    setErro(null);
    iniciar(async () => {
      try {
        const resposta = await fetch("/api/auth/sign-out", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
        if (!resposta.ok) {
          setErro(
            resposta.status === 403
              ? "A origem da requisição não foi aceita. Recarregue a página e tente de novo."
              : "Não foi possível sair agora. Tente novamente.",
          );
          return;
        }
        router.replace("/");
        router.refresh();
      } catch {
        setErro("Não foi possível falar com o servidor agora.");
      }
    });
  }

  return (
    <div className={containerClassName ? `sair ${containerClassName}` : "sair"} style={style}>
      <button
        type="button"
        className={className}
        onClick={sair}
        disabled={pendente}
        aria-busy={pendente}
        aria-label={rotuloAcessivel}
      >
        {icone ? <Icone nome="voltar" /> : null}
        {pendente ? "Saindo…" : rotulo}
      </button>
      <span aria-live="polite" className="sr-only">
        {pendente ? "Encerrando a sessão" : erro}
      </span>
      {erro ? (
        <p className="field-erro mt-8" role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
