"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Icone } from "../icones";
import { Selo } from "../ui";
import { useOfertaVersao } from "./oferta-versao";
import { registrarPreco, transicionarOferta } from "@/modules/moderacao/actions";

type Destino = "rascunho" | "ativa" | "em_revisao" | "encerrada";

export function OfertaTransicoes({
  oferta,
}: {
  oferta: { id: string; versao: number; destinos: Destino[] };
}) {
  const router = useRouter();
  const contexto = useOfertaVersao();
  const [versaoLocal, setVersaoLocal] = useState(oferta.versao);

  useEffect(() => {
    setVersaoLocal(oferta.versao);
  }, [oferta.versao]);

  const versao = contexto?.versao ?? versaoLocal;

  function atualizarVersao(novaVersao: number) {
    setVersaoLocal(novaVersao);
    contexto?.definirVersao(novaVersao);
  }

  const [motivo, setMotivo] = useState("");
  const [checagem, setChecagem] = useState({
    destino: false,
    correspondencia: false,
    elegibilidade: false,
    afiliado: false,
  });
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const temAtivacao = oferta.destinos.includes("ativa");
  const checagemCompleta =
    checagem.destino &&
    checagem.correspondencia &&
    checagem.elegibilidade &&
    checagem.afiliado;

  function executar(destino: Destino) {
    setErro(null);
    setMensagem(null);
    if (motivo.trim().length < 3) {
      setErro("Informe um motivo com pelo menos 3 caracteres.");
      return;
    }
    if (destino === "ativa" && !checagemCompleta) {
      setErro("Confirme todas as checagens de publicação antes de ativar.");
      return;
    }
    iniciar(async () => {
      const resultado = await transicionarOferta({
        id: oferta.id,
        versao,
        destino,
        motivo: motivo.trim(),
        ...(destino === "ativa" ? { checagem } : {}),
      });
      if (resultado.ok) {
        atualizarVersao(resultado.data.versao);
        setMensagem(`Oferta agora está ${resultado.data.estado}.`);
        setMotivo("");
        router.refresh();
        return;
      }
      setErro(
        resultado.error.status === 409
          ? "A versão mudou ou a transição não é permitida. Recarregue a página."
          : resultado.error.status === 422
            ? "Não foi possível publicar: confira destino, loja, variante e link."
            : "Não foi possível mudar o estado da oferta.",
      );
    });
  }

  return (
    <section className="form-card" aria-labelledby="titulo-transicoes">
      <h2 id="titulo-transicoes" className="t-heading">
        Transições de estado
      </h2>
      <p className="t-caption subtle mt-8">
        Versão esperada: <span className="mono">{versao}</span>. Toda mudança registra
        auditoria.
      </p>

      {oferta.destinos.length === 0 ? (
        <p className="estado-aviso mt-16 t-small">
          <Icone nome="info" size={16} /> Oferta encerrada é terminal.
        </p>
      ) : (
        <>
          <div className="field mt-16">
            <label htmlFor="transicao-motivo">Motivo</label>
            <textarea
              id="transicao-motivo"
              className="textarea"
              style={{ minHeight: 72 }}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={2000}
            />
          </div>

          {temAtivacao ? (
            <fieldset className="fieldset">
              <legend>Checagem de publicação</legend>
              <div className="pilha" style={{ gap: "var(--space-8)" }}>
                {(
                  [
                    ["destino", "Destino e host HTTPS conferidos"],
                    ["correspondencia", "Anúncio, vendedor e variante correspondem"],
                    ["elegibilidade", "Produto publicado e loja ativa"],
                    ["afiliado", "Identificação de afiliado confirmada"],
                  ] as const
                ).map(([chave, rotulo]) => (
                  <label key={chave} className="linha t-small" style={{ gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={checagem[chave]}
                      onChange={(e) =>
                        setChecagem((atual) => ({ ...atual, [chave]: e.target.checked }))
                      }
                      style={{ width: 18, height: 18 }}
                    />
                    {rotulo}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <div className="acao-form">
            {oferta.destinos.map((destino) => (
              <button
                key={destino}
                type="button"
                className={`btn ${destino === "encerrada" ? "btn-destrutivo" : destino === "ativa" ? "btn-primario" : "btn-secundario"}`}
                onClick={() => executar(destino)}
                disabled={pendente || (destino === "ativa" && !checagemCompleta)}
                aria-busy={pendente}
              >
                {destino === "ativa"
                  ? "Publicar oferta"
                  : destino === "em_revisao"
                    ? "Suspender para revisão"
                    : destino === "encerrada"
                      ? "Encerrar oferta"
                      : "Voltar a rascunho"}
              </button>
            ))}
          </div>
        </>
      )}

      <span aria-live="polite" className="sr-only">
        {mensagem ?? erro}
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
    </section>
  );
}

export function RegistrarPreco({
  ofertaId,
  varianteId,
  fontes,
}: {
  ofertaId: string;
  varianteId: string;
  fontes: Array<{ fonteRef: string; condicao: string }>;
}) {
  const router = useRouter();
  const [fonteRef, setFonteRef] = useState(fontes[0]?.fonteRef ?? "");
  const [condicao, setCondicao] = useState(fontes[0]?.condicao ?? "");
  const [centavos, setCentavos] = useState("");
  const [origemId, setOrigemId] = useState("");
  const [observadoEm, setObservadoEm] = useState("");
  const [frete, setFrete] = useState("");
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErro(null);
    setMensagem(null);
    const valor = Number.parseInt(centavos, 10);
    if (!Number.isFinite(valor) || valor <= 0) {
      setErro("Informe o valor em centavos (inteiro positivo).");
      return;
    }
    if (!observadoEm) {
      setErro("Informe a data e hora da observação.");
      return;
    }
    const freteValor = frete.trim() ? Number.parseInt(frete, 10) : undefined;
    iniciar(async () => {
      const resultado = await registrarPreco({
        ofertaId,
        varianteId,
        fonteRef,
        origemId,
        centavos: valor,
        moeda: "BRL",
        observadoEm: new Date(observadoEm).toISOString(),
        condicao,
        ...(freteValor !== undefined && Number.isFinite(freteValor)
          ? { freteCentavos: freteValor }
          : {}),
      });
      if (resultado.ok) {
        setMensagem(
          resultado.data.criado
            ? "Observação registrada."
            : "Observação já existia com o mesmo conteúdo.",
        );
        setCentavos("");
        setOrigemId("");
        setObservadoEm("");
        setFrete("");
        router.refresh();
        return;
      }
      setErro(
        resultado.error.status === 409
          ? "Já existe observação com a mesma chave e conteúdo diferente."
          : resultado.error.status === 422
            ? "Oferta, variante, fonte, condição ou data inválidas."
            : "Não foi possível registrar o preço.",
      );
    });
  }

  return (
    <section className="form-card" aria-labelledby="titulo-preco">
      <h2 id="titulo-preco" className="t-heading">
        Registrar observação de preço
      </h2>
      <p className="t-caption subtle mt-8">
        Somente oferta publicada, fonte autorizada e data não futura.
      </p>
      <form onSubmit={enviar} noValidate className="mt-16">
        <div className="grade-form">
          <div className="field">
            <label htmlFor="preco-fonte">Fonte</label>
            <select
              id="preco-fonte"
              className="select"
              value={fonteRef}
              onChange={(e) => {
                const valor = e.target.value;
                setFonteRef(valor);
                setCondicao(fontes.find((f) => f.fonteRef === valor)?.condicao ?? "");
              }}
            >
              {fontes.map((fonte) => (
                <option key={fonte.fonteRef} value={fonte.fonteRef}>
                  {fonte.fonteRef} · {fonte.condicao}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="preco-centavos">Valor em centavos</label>
            <input
              id="preco-centavos"
              className="input mono"
              inputMode="numeric"
              value={centavos}
              onChange={(e) => setCentavos(e.target.value.replace(/\D/g, ""))}
              placeholder="189990"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="preco-origem">ID de origem</label>
            <input
              id="preco-origem"
              className="input mono"
              value={origemId}
              onChange={(e) => setOrigemId(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="preco-data">Observado em</label>
            <input
              id="preco-data"
              type="datetime-local"
              className="input"
              value={observadoEm}
              onChange={(e) => setObservadoEm(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="preco-frete">Frete em centavos (opcional)</label>
            <input
              id="preco-frete"
              className="input mono"
              inputMode="numeric"
              value={frete}
              onChange={(e) => setFrete(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div className="field">
            <label htmlFor="preco-condicao">Condição</label>
            <input
              id="preco-condicao"
              className="input"
              value={condicao}
              readOnly
            />
          </div>
        </div>
        <button
          type="submit"
          className="btn btn-primario btn-sm"
          disabled={pendente || !fontes.length}
          aria-busy={pendente}
        >
          {pendente ? "Registrando…" : "Registrar preço"}
        </button>
        {!fontes.length ? (
          <p className="t-caption subtle mt-8">
            A loja não tem fonte autorizada a armazenar preços.
          </p>
        ) : null}
      </form>
      <span aria-live="polite" className="sr-only">
        {mensagem ?? erro}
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
      <p className="t-caption subtle mt-8">
        <Selo tom="info" icone="info">
          histórico e auditoria
        </Selo>
      </p>
    </section>
  );
}
