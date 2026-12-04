"use client";

import { useEffect, useState, useTransition } from "react";

import { Dialogo } from "./dialogo";
import { Icone } from "./icones";
import { Selo } from "./ui";
import { dataHora, moeda } from "@/lib/formato";
import type { AlertaPreco as AlertaPrecoDados } from "@/modules/membros";
import {
  cancelarAlertaPreco,
  criarAlertaPreco,
  editarAlertaPreco,
  listarAlertasPreco,
  marcarAlertaPrecoLido,
} from "@/modules/membros/actions";

function centavosDe(texto: string): number | null {
  const limpo = texto.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const valor = Number(limpo);
  if (!Number.isFinite(valor) || valor <= 0) return null;
  return Math.round(valor * 100);
}

function textoDeCentavos(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

function mensagemErro(status: number): string {
  if (status === 401) return "Entre com Discord para usar alertas de preço.";
  if (status === 403) return "Sua conta não está confirmada na comunidade.";
  if (status === 404) return "Variante indisponível para alertas.";
  if (status === 409) return "Já existe um alerta ativo com outro alvo. Edite o alvo existente.";
  if (status === 429) return "Muitas alterações em pouco tempo. Aguarde um minuto.";
  if (status === 400 || status === 422) return "Informe um alvo válido, maior que zero.";
  return "Não foi possível atualizar o alerta agora.";
}

export function AlertaPreco({ varianteId }: { varianteId: string }) {
  const [alerta, setAlerta] = useState<AlertaPrecoDados | null>(null);
  const [alvo, setAlvo] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro(null);
    listarAlertasPreco({ pagina: 1 }).then((resultado) => {
      if (!ativo) return;
      if (resultado.ok) {
        const encontrado =
          resultado.data.itens.find(
            (item) => item.varianteId === varianteId && item.estado !== "cancelled",
          ) ?? null;
        setAlerta(encontrado);
        setAlvo(encontrado ? textoDeCentavos(encontrado.alvoCentavos) : "");
      } else {
        setErro(
          resultado.error.status === 401
            ? "Entre com Discord para usar alertas de preço."
            : "Não foi possível carregar seu alerta.",
        );
      }
      setCarregando(false);
    });
    return () => {
      ativo = false;
    };
  }, [varianteId]);

  function executar(acao: () => Promise<void>) {
    setErro(null);
    setMensagem(null);
    iniciar(acao);
  }

  function criar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const alvoCentavos = centavosDe(alvo);
    if (!alvoCentavos) {
      setErro("Informe um alvo válido, maior que zero.");
      return;
    }
    executar(async () => {
      const resultado = await criarAlertaPreco({ varianteId, alvoCentavos });
      if (resultado.ok) {
        setAlerta(resultado.data);
        setMensagem("Alerta criado. Avisaremos quando o preço atingir o alvo.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  function editar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!alerta) return;
    const alvoCentavos = centavosDe(alvo);
    if (!alvoCentavos) {
      setErro("Informe um alvo válido, maior que zero.");
      return;
    }
    executar(async () => {
      const resultado = await editarAlertaPreco({ alertaId: alerta.id, alvoCentavos });
      if (resultado.ok) {
        setAlerta(resultado.data);
        setMensagem("Alvo do alerta atualizado.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  function cancelar() {
    if (!alerta) return;
    executar(async () => {
      const resultado = await cancelarAlertaPreco({ alertaId: alerta.id });
      if (resultado.ok) {
        setAlerta(resultado.data);
        setMensagem("Alerta cancelado.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  function marcarLido() {
    if (!alerta) return;
    executar(async () => {
      const resultado = await marcarAlertaPrecoLido({ alertaId: alerta.id });
      if (resultado.ok) {
        setAlerta(resultado.data);
        setMensagem("Alerta marcado como lido.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  if (carregando) {
    return <p className="t-caption subtle">Carregando alerta de preço…</p>;
  }

  return (
    <div className="alerta-preco">
      {alerta ? (
        <div className="pilha" style={{ gap: "var(--space-8)" }}>
          <div className="linha" style={{ justifyContent: "space-between" }}>
            <Selo
              tom={alerta.estado === "triggered" ? "sucesso" : "info"}
              icone={alerta.estado === "triggered" ? "check" : "relogio"}
            >
              {alerta.estado === "triggered" ? "Alvo atingido" : "Alerta de preço"}
            </Selo>
            <span className="t-caption subtle">
              alvo <span className="mono">{moeda(alerta.alvoCentavos)}</span>
            </span>
          </div>

          {alerta.estado === "triggered" ? (
            <>
              <p className="t-caption subtle">
                Disparado em {dataHora(alerta.disparadoEm)}.
                {alerta.lidoEm ? ` Lido em ${dataHora(alerta.lidoEm)}.` : ""}
              </p>
              {!alerta.lidoEm ? (
                <button
                  type="button"
                  className="btn btn-secundario btn-sm"
                  onClick={marcarLido}
                  disabled={pendente}
                  aria-busy={pendente}
                >
                  <Icone nome="check" size={14} /> Marcar como lido
                </button>
              ) : null}
            </>
          ) : alerta.estado === "active" ? (
            <form onSubmit={editar} noValidate className="linha" style={{ gap: "var(--space-8)" }}>
              <div className="field" style={{ marginBottom: 0, flex: 1 }}>
                <label htmlFor={`alerta-${varianteId}`} className="t-caption">
                  Novo alvo (R$)
                </label>
                <input
                  id={`alerta-${varianteId}`}
                  className="input mono"
                  inputMode="decimal"
                  value={alvo}
                  onChange={(evento) => setAlvo(evento.target.value)}
                  aria-invalid={Boolean(erro)}
                  disabled={pendente}
                />
              </div>
              <button
                type="submit"
                className="btn btn-secundario btn-sm"
                disabled={pendente}
                aria-busy={pendente}
              >
                Atualizar
              </button>
              <button
                type="button"
                className="btn btn-fantasma btn-sm"
                onClick={cancelar}
                disabled={pendente}
              >
                Cancelar alerta
              </button>
            </form>
          ) : (
            <p className="t-caption subtle">Este alerta foi cancelado.</p>
          )}
        </div>
      ) : (
        <Dialogo
          rotuloGatilho="Criar alerta de preço"
          titulo="Avisar quando o preço cair"
          descricao="Você recebe o aviso na sua área quando uma observação elegível atingir o alvo. O alerta não altera o preço nem a oferta."
          variante="fantasma"
          icone="relogio"
        >
          <form onSubmit={criar} noValidate>
            <div className="field">
              <label htmlFor={`alerta-novo-${varianteId}`}>Alvo em reais (R$)</label>
              <input
                id={`alerta-novo-${varianteId}`}
                className="input mono"
                inputMode="decimal"
                placeholder="199,90"
                value={alvo}
                onChange={(evento) => setAlvo(evento.target.value)}
                aria-invalid={Boolean(erro)}
                required
                disabled={pendente}
              />
            </div>
            <button
              type="submit"
              className="btn btn-primario btn-sm"
              disabled={pendente}
              aria-busy={pendente}
            >
              {pendente ? "Salvando…" : "Criar alerta"}
            </button>
          </form>
        </Dialogo>
      )}

      <span aria-live="polite" className="sr-only">
        {mensagem ?? erro ?? ""}
      </span>
      {mensagem ? (
        <p className="t-caption subtle mt-8" role="status">
          {mensagem}
        </p>
      ) : null}
      {erro ? (
        <p className="field-erro mt-8" role="alert">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
