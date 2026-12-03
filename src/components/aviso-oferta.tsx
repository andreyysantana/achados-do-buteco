"use client";

import { useState, useTransition } from "react";

import { Dialogo } from "./dialogo";
import { avisarOfertaEncerrada } from "@/modules/membros/actions";

export function AvisoOferta({ ofertaId }: { ofertaId: string }) {
  const [motivo, setMotivo] = useState("");
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    const texto = motivo.trim();
    if (texto.length < 3) {
      setErro("Descreva o motivo com pelo menos 3 caracteres.");
      return;
    }
    iniciar(async () => {
      const resultado = await avisarOfertaEncerrada({
        ofertaId,
        motivo: texto,
      });
      if (resultado.ok) {
        setMensagem("Aviso enviado para revisão. Obrigado!");
        setMotivo("");
      } else {
        setErro(
          resultado.error.status === 401
            ? "Entre com Discord para enviar um aviso."
            : resultado.error.status === 403
              ? "Sua conta não está confirmada na comunidade."
              : "Não foi possível enviar o aviso agora.",
        );
      }
    });
  }

  return (
    <Dialogo
      rotuloGatilho="Avisar problema"
      titulo="Avisar que a oferta encerrou"
      descricao="Seu aviso vai para a fila de revisão da moderação. A oferta não muda de estado automaticamente."
      variante="fantasma"
      icone="alerta"
    >
      <form onSubmit={enviar} noValidate>
        <div className="field">
          <label htmlFor="motivo-aviso">Motivo</label>
          <textarea
            id="motivo-aviso"
            name="motivo"
            className="textarea"
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
            maxLength={2000}
            aria-invalid={Boolean(erro)}
            aria-describedby={erro ? "erro-aviso" : undefined}
            required
          />
          {erro ? (
            <span id="erro-aviso" className="field-erro" role="alert">
              {erro}
            </span>
          ) : null}
        </div>
        <button
          type="submit"
          className="btn btn-primario btn-sm"
          disabled={pendente}
          aria-busy={pendente}
        >
          {pendente ? "Enviando…" : "Enviar aviso"}
        </button>
        <span aria-live="polite" className="sr-only">
          {mensagem}
        </span>
        {mensagem ? (
          <p className="t-caption subtle mt-8" role="status">
            {mensagem}
          </p>
        ) : null}
      </form>
    </Dialogo>
  );
}
