"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Icone } from "../icones";
import { Selo } from "../ui";
import { useOfertaVersao } from "./oferta-versao";
import { salvarOferta } from "@/modules/moderacao/actions";

type Loja = { id: string; nome: string; ativa: boolean };
type Variante = { id: string; nome: string; produtoTitulo: string };

export type OfertaEdicao = {
  id: string;
  versao: number;
  estado: string;
  varianteId: string;
  lojaId: string;
  anuncioRef: string | null;
  vendedorRef: string | null;
  urlAfiliada: string;
  rotuloAfiliado: string;
};

export function OfertaForm({
  lojas,
  variantes,
  oferta,
}: {
  lojas: Loja[];
  variantes: Variante[];
  oferta?: OfertaEdicao;
}) {
  const router = useRouter();
  const contexto = useOfertaVersao();
  const [versaoLocal, setVersaoLocal] = useState(oferta?.versao);

  useEffect(() => {
    if (oferta?.versao !== undefined) setVersaoLocal(oferta.versao);
  }, [oferta?.versao]);

  const versao = contexto?.versao ?? versaoLocal;

  function atualizarVersao(novaVersao: number) {
    setVersaoLocal(novaVersao);
    contexto?.definirVersao(novaVersao);
  }

  const [varianteId, setVarianteId] = useState(oferta?.varianteId ?? variantes[0]?.id ?? "");
  const [lojaId, setLojaId] = useState(oferta?.lojaId ?? lojas[0]?.id ?? "");
  const [anuncioRef, setAnuncioRef] = useState(oferta?.anuncioRef ?? "");
  const [vendedorRef, setVendedorRef] = useState(oferta?.vendedorRef ?? "");
  const [urlAfiliada, setUrlAfiliada] = useState(oferta?.urlAfiliada ?? "");
  const [rotuloAfiliado, setRotuloAfiliado] = useState(oferta?.rotuloAfiliado ?? "");
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const travada = oferta?.estado === "encerrada";

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErros({});
    setMensagem(null);
    iniciar(async () => {
      const resultado = await salvarOferta({
        ...(oferta ? { id: oferta.id, versao } : {}),
        varianteId,
        lojaId,
        anuncioRef,
        vendedorRef: vendedorRef.trim() || undefined,
        urlAfiliada,
        rotuloAfiliado,
      });
      if (resultado.ok) {
        atualizarVersao(resultado.data.versao);
        setMensagem("Oferta salva.");
        if (!oferta) router.push(`/admin/ofertas/${resultado.data.id}`);
        else router.refresh();
        return;
      }
      if (resultado.error.fields) setErros(resultado.error.fields);
      setMensagem(
        resultado.error.status === 409
          ? "Conflito ao salvar. A oferta ativa não permite trocar o destino; recarregue e confira a versão."
          : resultado.error.status === 422
            ? "Destino inválido para a loja. A URL precisa ser HTTPS e do host permitido."
            : resultado.error.status === 400
              ? "Revise os campos destacados."
              : "Não foi possível salvar a oferta.",
      );
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="form-card pilha" style={{ gap: "var(--space-16)" }}>
      {oferta ? (
        <div className="linha" style={{ justifyContent: "space-between" }}>
          <Selo tom={oferta.estado === "ativa" ? "sucesso" : oferta.estado === "em_revisao" ? "aviso" : oferta.estado === "encerrada" ? "perigo" : "neutra"}>
            {oferta.estado}
          </Selo>
          <Selo tom="info">versão {versao}</Selo>
        </div>
      ) : null}

      {mensagem ? (
        <div
          className={Object.keys(erros).length ? "estado-erro" : "estado-aviso"}
          role="status"
        >
          <Icone nome={Object.keys(erros).length ? "alerta" : "check"} size={16} />
          <p className="t-small">{mensagem}</p>
        </div>
      ) : null}

      <div className="grade-form">
        <div className="field">
          <label htmlFor="oferta-variante">Variante</label>
          <select
            id="oferta-variante"
            className="select"
            value={varianteId}
            onChange={(e) => setVarianteId(e.target.value)}
            disabled={travada}
            required
          >
            {variantes.map((variante) => (
              <option key={variante.id} value={variante.id}>
                {variante.produtoTitulo} · {variante.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="oferta-loja">Loja</label>
          <select
            id="oferta-loja"
            className="select"
            value={lojaId}
            onChange={(e) => setLojaId(e.target.value)}
            disabled={travada}
            required
          >
            {lojas.map((loja) => (
              <option key={loja.id} value={loja.id}>
                {loja.nome}
                {loja.ativa ? "" : " (inativa)"}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="oferta-anuncio">Referência do anúncio</label>
          <input
            id="oferta-anuncio"
            className="input"
            value={anuncioRef}
            onChange={(e) => setAnuncioRef(e.target.value)}
            disabled={travada}
            required
            aria-invalid={Boolean(erros.anuncioRef)}
          />
          {erros.anuncioRef ? <span className="field-erro">{erros.anuncioRef[0]}</span> : null}
        </div>
        <div className="field">
          <label htmlFor="oferta-vendedor">Vendedor (opcional)</label>
          <input
            id="oferta-vendedor"
            className="input"
            value={vendedorRef}
            onChange={(e) => setVendedorRef(e.target.value)}
            disabled={travada}
          />
        </div>
        <div className="field" style={{ gridColumn: "1 / -1" }}>
          <label htmlFor="oferta-url">URL afiliada (HTTPS)</label>
          <input
            id="oferta-url"
            type="url"
            className="input"
            value={urlAfiliada}
            onChange={(e) => setUrlAfiliada(e.target.value)}
            disabled={travada}
            placeholder="https://"
            required
            aria-invalid={Boolean(erros.urlAfiliada)}
          />
          {erros.urlAfiliada ? (
            <span className="field-erro">{erros.urlAfiliada[0]}</span>
          ) : (
            <span className="field-dica">
              Precisa ser do host exato autorizado pela loja. Oferta ativa não troca de
              link sem revisão.
            </span>
          )}
        </div>
        <div className="field" style={{ gridColumn: "1 / -1" }}>
          <label htmlFor="oferta-rotulo">Rótulo de afiliado</label>
          <input
            id="oferta-rotulo"
            className="input"
            value={rotuloAfiliado}
            onChange={(e) => setRotuloAfiliado(e.target.value)}
            disabled={travada}
            required
            aria-invalid={Boolean(erros.rotuloAfiliado)}
          />
          {erros.rotuloAfiliado ? (
            <span className="field-erro">{erros.rotuloAfiliado[0]}</span>
          ) : null}
        </div>
      </div>

      {travada ? (
        <p className="estado-aviso t-small">
          <Icone nome="info" size={16} /> Oferta encerrada é somente leitura.
        </p>
      ) : (
        <div className="acao-form">
          <button
            type="submit"
            className="btn btn-primario"
            disabled={pendente}
            aria-busy={pendente}
          >
            {pendente ? "Salvando…" : "Salvar oferta"}
          </button>
          <Link href="/admin/ofertas" className="btn btn-secundario">
            Cancelar
          </Link>
        </div>
      )}
    </form>
  );
}
