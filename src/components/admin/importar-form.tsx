"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Icone } from "../icones";
import { importarPorUrl } from "@/modules/importacao/actions";

type Loja = { id: string; nome: string };

function mensagemDeErro(
  status: number,
  fields: Record<string, string[]> | undefined,
): string {
  if (status === 429) {
    return "Limite de importações atingido. Aguarde cerca de um minuto e tente de novo.";
  }
  if (status === 503) {
    return "A importação por IA está indisponível agora. Confira a configuração do servidor e tente mais tarde.";
  }
  if (status === 422) {
    return "A loja selecionada ou a URL não atendem às regras de importação. Confira a loja ativa, o domínio permitido e o perfil configurado.";
  }
  if (status === 409) {
    return "Já existe uma importação para esta URL em um estado que impede uma nova submissão.";
  }
  if (status === 404) {
    return "Loja não encontrada. Selecione uma loja ativa.";
  }
  if (status === 403) {
    return "Sua conta não tem permissão para importar produtos.";
  }
  if (status === 401) {
    return "Sua sessão expirou. Entre novamente para importar.";
  }
  if (status === 400) {
    return (
      fields?.url?.[0] ??
      fields?.lojaId?.[0] ??
      "Revise a URL: ela precisa ser HTTPS e sem credenciais."
    );
  }
  return "Não foi possível importar agora. Tente novamente em instantes.";
}

export function ImportarForm({ lojas }: { lojas: Loja[] }) {
  const router = useRouter();
  const [lojaId, setLojaId] = useState(lojas[0]?.id ?? "");
  const [url, setUrl] = useState("");
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [job, setJob] = useState<{ jobId: string; estado: string } | null>(null);

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    setAviso(null);
    setJob(null);
    if (!lojaId) {
      setErro("Selecione uma loja ativa.");
      return;
    }
    if (!url.trim()) {
      setErro("Informe a URL HTTPS do anúncio.");
      return;
    }
    iniciar(async () => {
      const resultado = await importarPorUrl({ url: url.trim(), lojaId });
      if (resultado.ok) {
        if (resultado.data.productId) {
          router.push(`/admin/produtos/${resultado.data.productId}`);
          return;
        }
        setJob({ jobId: resultado.data.jobId, estado: resultado.data.estado });
        setAviso(
          resultado.data.reutilizado
            ? "Já existe uma importação em andamento para esta URL. Nenhum rascunho novo foi criado."
            : "Importação iniciada. O rascunho ficará disponível quando a coleta terminar.",
        );
        return;
      }
      setErro(mensagemDeErro(resultado.error.status, resultado.error.fields));
    });
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      className="form-card pilha"
      style={{ gap: "var(--space-16)" }}
    >
      <p className="t-small muted">
        A importação gera um rascunho com os fatos verificáveis da página. A
        recomendação editorial continua pendente de revisão antes de publicar.
      </p>

      <div className="grade-form">
        <div className="field">
          <label htmlFor="importar-loja">Loja ativa</label>
          <select
            id="importar-loja"
            className="select"
            value={lojaId}
            onChange={(evento) => setLojaId(evento.target.value)}
            disabled={!lojas.length}
            required
          >
            {lojas.map((loja) => (
              <option key={loja.id} value={loja.id}>
                {loja.nome}
              </option>
            ))}
          </select>
          <span className="field-dica">
            Somente lojas ativas com perfil de importação configurado.
          </span>
        </div>

        <div className="field">
          <label htmlFor="importar-url">URL do anúncio</label>
          <input
            id="importar-url"
            type="url"
            className="input"
            value={url}
            onChange={(evento) => setUrl(evento.target.value)}
            placeholder="https://loja.example/produto"
            disabled={!lojas.length}
            required
            aria-invalid={Boolean(erro)}
            aria-describedby="importar-url-dica"
          />
          <span className="field-dica" id="importar-url-dica">
            Precisa ser HTTPS, do host permitido pela loja, e não pode conter
            credenciais.
          </span>
        </div>
      </div>

      <span aria-live="polite" className="sr-only">
        {aviso ?? erro}
      </span>
      {erro ? (
        <div className="estado-erro" role="alert">
          <Icone nome="alerta" size={16} />
          <p className="t-small">{erro}</p>
        </div>
      ) : null}
      {aviso ? (
        <div className="estado-aviso" role="status">
          <Icone nome="info" size={16} />
          <p className="t-small">{aviso}</p>
        </div>
      ) : null}
      {job ? (
        <p className="t-caption subtle">
          Job <span className="mono">{job.jobId}</span> · estado{" "}
          <span className="mono">{job.estado}</span>.{" "}
          <Link href="/admin/produtos" className="link">
            Ver rascunhos
          </Link>
          .
        </p>
      ) : null}

      <div className="acao-form">
        <button
          type="submit"
          className="btn btn-primario"
          disabled={pendente || !lojas.length}
          aria-busy={pendente}
        >
          {pendente ? "Importando…" : "Importar anúncio"}
        </button>
        <Link href="/admin/produtos" className="btn btn-secundario">
          Ver produtos
        </Link>
      </div>
    </form>
  );
}
