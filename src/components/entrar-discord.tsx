"use client";

import { useState, useTransition } from "react";

import { Icone } from "./icones";

export function EntrarDiscord({ retorno }: { retorno: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function entrar() {
    setErro(null);
    iniciar(async () => {
      try {
        const resposta = await fetch("/api/auth/sign-in/social", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ provider: "discord", callbackURL: retorno }),
        });
        const dados: unknown = await resposta.json().catch(() => null);
        if (!resposta.ok) {
          const status =
            dados && typeof dados === "object" && "error" in dados
              ? (dados as { error?: { status?: number } }).error?.status
              : resposta.status;
          setErro(
            status === 403
              ? "A origem da requisição não foi aceita. Recarregue a página e tente de novo."
              : status === 503
                ? "O Discord não está configurado nesta instalação."
                : "Não foi possível iniciar o login. Tente novamente.",
          );
          return;
        }
        const url =
          dados && typeof dados === "object" && "url" in dados
            ? (dados as { url?: string }).url
            : null;
        if (url) {
          window.location.href = url;
          return;
        }
        setErro("Resposta inesperada do provedor. Tente novamente.");
      } catch {
        setErro("Não foi possível falar com o Discord agora.");
      }
    });
  }

  return (
    <div>
      <button
        type="button"
        className="btn btn-primario btn-bloco cta-principal"
        onClick={entrar}
        disabled={pendente}
        aria-busy={pendente}
      >
        <Icone nome="controle" />
        {pendente ? "Conectando ao Discord…" : "Entrar com Discord"}
      </button>
      <span aria-live="polite" className="sr-only">
        {pendente ? "Abrindo o Discord" : erro}
      </span>
      {erro ? (
        <div className="estado-erro mt-16" role="alert">
          <Icone nome="alerta" size={18} />
          <p className="t-small">{erro}</p>
        </div>
      ) : null}
    </div>
  );
}
