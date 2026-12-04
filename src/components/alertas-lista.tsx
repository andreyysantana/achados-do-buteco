"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { Icone } from "./icones";
import { Card, Selo, Vazio } from "./ui";
import { data, dataHora, moeda } from "@/lib/formato";
import type { ListaAlertasPreco } from "@/modules/membros";
import {
  cancelarAlertaPreco,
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
  if (status === 404) return "Alerta ou variante indisponível.";
  if (status === 409) return "O alerta não está no estado esperado. Recarregue a lista.";
  if (status === 429) return "Muitas alterações em pouco tempo. Aguarde um minuto.";
  if (status === 400 || status === 422) return "Informe um alvo válido, maior que zero.";
  return "Não foi possível atualizar o alerta agora.";
}

const rotuloEstado = {
  active: { texto: "Ativo", tom: "info" as const, icone: "relogio" as const },
  triggered: { texto: "Alvo atingido", tom: "sucesso" as const, icone: "check" as const },
  cancelled: { texto: "Cancelado", tom: "neutra" as const, icone: "x" as const },
};

type ItemLista = ListaAlertasPreco["itens"][number];

function ItemAlerta({
  item,
  aoAtualizar,
}: {
  item: ItemLista;
  aoAtualizar: (alerta: ItemLista) => void;
}) {
  const [alvo, setAlvo] = useState(textoDeCentavos(item.alvoCentavos));
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const estado = rotuloEstado[item.estado];

  function executar(acao: () => Promise<void>) {
    setErro(null);
    setMensagem(null);
    iniciar(acao);
  }

  function editar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const alvoCentavos = centavosDe(alvo);
    if (!alvoCentavos) {
      setErro("Informe um alvo válido, maior que zero.");
      return;
    }
    executar(async () => {
      const resultado = await editarAlertaPreco({ alertaId: item.id, alvoCentavos });
      if (resultado.ok) {
        aoAtualizar({ ...item, ...resultado.data });
        setMensagem("Alvo atualizado.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  function cancelar() {
    executar(async () => {
      const resultado = await cancelarAlertaPreco({ alertaId: item.id });
      if (resultado.ok) {
        aoAtualizar({ ...item, ...resultado.data });
        setMensagem("Alerta cancelado.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  function marcarLido() {
    executar(async () => {
      const resultado = await marcarAlertaPrecoLido({ alertaId: item.id });
      if (resultado.ok) {
        aoAtualizar({ ...item, ...resultado.data });
        setMensagem("Alerta marcado como lido.");
        return;
      }
      setErro(mensagemErro(resultado.error.status));
    });
  }

  return (
    <li>
      <Card>
        <div className="linha" style={{ justifyContent: "space-between" }}>
          <Selo tom={estado.tom} icone={estado.icone}>
            {estado.texto}
          </Selo>
          <span className="t-caption subtle">
            criado em <time dateTime={item.criadoEm ?? undefined}>{data(item.criadoEm)}</time>
          </span>
        </div>

        <h3 className="t-heading mt-8">
          {item.produtoTitulo ?? "Produto indisponível"}
        </h3>
        <p className="t-small muted mt-8">
          Alvo: <span className="mono">{moeda(item.alvoCentavos)}</span>
        </p>

        {item.estado === "triggered" ? (
          <div className="estado-aviso mt-12" role="status">
            <Icone nome="alerta" size={16} />
            <p className="t-small">
              {item.notificacao?.estado === "disponivel" ? (
                <>
                  Preço atingido: <span className="mono">{moeda(item.notificacao.precoCentavos)}</span>.{" "}
                  <Link href={item.notificacao.url} className="link">
                    Ver produto
                  </Link>
                  .
                </>
              ) : (
                "Oferta indisponível ou sem dados públicos no momento. O alerta continua registrado."
              )}
            </p>
          </div>
        ) : null}

        {item.estado === "active" ? (
          <form onSubmit={editar} noValidate className="linha mt-12" style={{ gap: "var(--space-8)", flexWrap: "wrap" }}>
            <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
              <label htmlFor={`alerta-lista-${item.id}`} className="t-caption">
                Novo alvo (R$)
              </label>
              <input
                id={`alerta-lista-${item.id}`}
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
              Atualizar alvo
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
        ) : null}

        {item.estado === "triggered" && !item.lidoEm ? (
          <button
            type="button"
            className="btn btn-secundario btn-sm mt-12"
            onClick={marcarLido}
            disabled={pendente}
            aria-busy={pendente}
          >
            <Icone nome="check" size={14} /> Marcar como lido
          </button>
        ) : null}

        {item.estado === "triggered" && item.disparadoEm ? (
          <p className="t-caption subtle mt-8">
            Disparado em {dataHora(item.disparadoEm)}
            {item.lidoEm ? ` · lido em ${dataHora(item.lidoEm)}` : ""}.
          </p>
        ) : null}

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
      </Card>
    </li>
  );
}

export function AlertasLista() {
  const [lista, setLista] = useState<ListaAlertasPreco | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [carregandoMais, iniciarMais] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  async function carregar(pagina: number) {
    const resultado = await listarAlertasPreco({ pagina });
    if (!resultado.ok) {
      setErro(
        resultado.error.status === 401
          ? "Entre com Discord para ver seus alertas."
          : resultado.error.status === 403
            ? "Sua conta não está confirmada na comunidade."
            : "Não foi possível carregar seus alertas agora.",
      );
      setCarregando(false);
      return;
    }
    setErro(null);
    const dados = resultado.data as ListaAlertasPreco;
    setLista((atual) =>
      pagina === 1 || !atual
        ? dados
        : { ...dados, itens: [...atual.itens, ...dados.itens] },
    );
    setCarregando(false);
  }

  useEffect(() => {
    carregar(1);
  }, []);

  function atualizar(alerta: ItemLista) {
    setLista((atual) =>
      atual
        ? {
            ...atual,
            itens: atual.itens.map((item) => (item.id === alerta.id ? alerta : item)),
          }
        : atual,
    );
  }

  function carregarMais() {
    if (!lista) return;
    iniciarMais(async () => {
      await carregar(lista.pagina + 1);
    });
  }

  if (carregando) {
    return <p className="t-small subtle">Carregando alertas de preço…</p>;
  }

  if (erro) {
    return (
      <div className="estado-erro" role="alert">
        <Icone nome="alerta" size={16} />
        <p className="t-small">{erro}</p>
      </div>
    );
  }

  if (!lista?.itens.length) {
    return (
      <Vazio icone="relogio" titulo="Nenhum alerta de preço">
        Abra um produto e escolha “Criar alerta de preço” para ser avisado quando o
        valor cair.
      </Vazio>
    );
  }

  return (
    <div>
      <ul className="pilha sr-lista">
        {lista.itens.map((item) => (
          <ItemAlerta key={item.id} item={item} aoAtualizar={atualizar} />
        ))}
      </ul>
      {lista.temMais ? (
        <button
          type="button"
          className="btn btn-secundario btn-sm mt-16"
          onClick={carregarMais}
          disabled={carregandoMais}
          aria-busy={carregandoMais}
        >
          {carregandoMais ? "Carregando…" : "Carregar mais"}
        </button>
      ) : null}
    </div>
  );
}
