"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Dialogo } from "../dialogo";
import { decidirRevisao } from "@/modules/moderacao/actions";

export function RevisaoDecisao({
  tipo,
  ids,
  alvo,
}: {
  tipo: "sugestao" | "aviso";
  ids: string[];
  alvo: string;
}) {
  const router = useRouter();
  const [decisao, setDecisao] = useState<"aprovada" | "rejeitada">("aprovada");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    setMensagem(null);
    if (motivo.trim().length < 3) {
      setErro("Informe um motivo com pelo menos 3 caracteres.");
      return;
    }
    iniciar(async () => {
      const resultado = await decidirRevisao({
        tipo,
        ids,
        decisao,
        motivo: motivo.trim(),
      });
      if (resultado.ok) {
        setMensagem(`Decisão registrada: ${resultado.data.estado}.`);
        setMotivo("");
        router.refresh();
        return;
      }
      setErro(
        resultado.error.status === 409
          ? "Este item já foi decidido. Recarregue a fila."
          : resultado.error.status === 422
            ? "Avisos de ofertas diferentes não podem ser decididos juntos."
            : "Não foi possível registrar a decisão.",
      );
    });
  }

  return (
    <Dialogo
      rotuloGatilho="Decidir"
      titulo={`Revisar ${tipo === "sugestao" ? "sugestão" : "aviso"}`}
      descricao={`Alvo: ${alvo}. A decisão registra autor e horário e não publica produto nem encerra oferta por conta própria.`}
      variante="primario"
      icone="check"
    >
      <form onSubmit={enviar}>
        <fieldset className="fieldset">
          <legend>Decisão</legend>
          <div className="linha" style={{ gap: "var(--space-16)" }}>
            <label className="linha t-small" style={{ gap: 6 }}>
              <input
                type="radio"
                name="decisao"
                value="aprovada"
                checked={decisao === "aprovada"}
                onChange={() => setDecisao("aprovada")}
              />
              Aprovar
            </label>
            <label className="linha t-small" style={{ gap: 6 }}>
              <input
                type="radio"
                name="decisao"
                value="rejeitada"
                checked={decisao === "rejeitada"}
                onChange={() => setDecisao("rejeitada")}
              />
              Recusar
            </label>
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor="revisao-motivo">Motivo</label>
          <textarea
            id="revisao-motivo"
            className="textarea"
            style={{ minHeight: 72 }}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={2000}
            required
            aria-invalid={Boolean(erro)}
          />
        </div>
        <button
          type="submit"
          className={`btn ${decisao === "rejeitada" ? "btn-destrutivo" : "btn-primario"}`}
          disabled={pendente}
          aria-busy={pendente}
        >
          {pendente ? "Registrando…" : `Confirmar ${decisao}`}
        </button>
        <span aria-live="polite" className="sr-only">
          {mensagem}
        </span>
        {mensagem ? (
          <p className="t-small mt-8" role="status" style={{ color: "var(--status-success)" }}>
            {mensagem}
          </p>
        ) : null}
        {erro ? (
          <p className="field-erro mt-8" role="alert">
            {erro}
          </p>
        ) : null}
      </form>
    </Dialogo>
  );
}
