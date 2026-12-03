"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { sugerirProduto } from "@/modules/membros/actions";

export function SugestaoForm() {
  const router = useRouter();
  const [descricao, setDescricao] = useState("");
  const [url, setUrl] = useState("");
  const [erros, setErros] = useState<{ descricao?: string; url?: string }>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErros({});
    setErroGeral(null);
    setMensagem(null);
    const texto = descricao.trim();
    if (texto.length < 3) {
      setErros({ descricao: "Descreva o produto com pelo menos 3 caracteres." });
      return;
    }
    iniciar(async () => {
      const resultado = await sugerirProduto({
        descricao: texto,
        url: url.trim() || undefined,
      });
      if (resultado.ok) {
        setDescricao("");
        setUrl("");
        setMensagem("Sugestão enviada para revisão. Obrigado!");
        router.refresh();
        return;
      }
      if (resultado.error.fields) {
        setErros({
          descricao: resultado.error.fields.descricao?.[0],
          url: resultado.error.fields.url?.[0],
        });
      }
      setErroGeral(
        resultado.error.status === 401
          ? "Entre com Discord para enviar sugestões."
          : resultado.error.status === 403
            ? "Sua conta não está confirmada na comunidade."
            : resultado.error.status === 400
              ? "Revise os campos destacados."
              : "Não foi possível enviar a sugestão agora.",
      );
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="form-card">
      <h2 className="t-heading">Sugerir um produto</h2>
      <p className="t-small muted mt-8">
        Descreva o achado. A sugestão entra na fila da moderação e não vira destino
        oficial automaticamente.
      </p>

      <div className="field mt-16">
        <label htmlFor="sugestao-descricao">
          Descrição do produto <span aria-hidden="true">*</span>
        </label>
        <textarea
          id="sugestao-descricao"
          name="descricao"
          className="textarea"
          value={descricao}
          onChange={(evento) => setDescricao(evento.target.value)}
          maxLength={2000}
          required
          aria-invalid={Boolean(erros.descricao)}
          aria-describedby={erros.descricao ? "erro-sugestao-descricao" : "dica-sugestao"}
        />
        <span id="dica-sugestao" className="field-dica">
          Nome, modelo e por que vale a pena.
        </span>
        {erros.descricao ? (
          <span id="erro-sugestao-descricao" className="field-erro" role="alert">
            {erros.descricao}
          </span>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor="sugestao-url">URL sugerida (opcional)</label>
        <input
          id="sugestao-url"
          name="url"
          type="url"
          className="input"
          placeholder="https://"
          value={url}
          onChange={(evento) => setUrl(evento.target.value)}
          aria-invalid={Boolean(erros.url)}
          aria-describedby={erros.url ? "erro-sugestao-url" : undefined}
        />
        {erros.url ? (
          <span id="erro-sugestao-url" className="field-erro" role="alert">
            {erros.url}
          </span>
        ) : null}
      </div>

      <button
        type="submit"
        className="btn btn-primario"
        disabled={pendente}
        aria-busy={pendente}
      >
        {pendente ? "Enviando…" : "Enviar sugestão"}
      </button>

      <span aria-live="polite" className="sr-only">
        {mensagem}
      </span>
      {mensagem ? (
        <p className="t-small mt-8" role="status" style={{ color: "var(--status-success)" }}>
          {mensagem}
        </p>
      ) : null}
      {erroGeral ? (
        <p className="field-erro mt-8" role="alert">
          {erroGeral}
        </p>
      ) : null}
    </form>
  );
}
