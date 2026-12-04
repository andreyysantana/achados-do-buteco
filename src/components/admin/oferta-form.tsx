"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Icone } from "../icones";
import { Selo } from "../ui";
import { useOfertaVersao } from "./oferta-versao";
import { dataHora, moeda } from "@/lib/formato";
import type { OfertaAdmin } from "@/modules/moderacao";
import { salvarOferta } from "@/modules/moderacao/actions";
import type { EntradaEditarOferta } from "@/modules/ofertas/comandos";

type Loja = { id: string; nome: string; ativa: boolean };
type Variante = { id: string; nome: string; produtoTitulo: string };

function paraCampoDataHora(iso: string | null | undefined): string {
  if (!iso) return "";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  const pad = (valor: number) => String(valor).padStart(2, "0");
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}T${pad(
    data.getHours(),
  )}:${pad(data.getMinutes())}`;
}

function rotuloDisponibilidade(disponibilidade: string | null | undefined): string {
  if (disponibilidade === "in_stock") return "em estoque";
  if (disponibilidade === "out_of_stock") return "esgotado";
  return "não informada";
}

export function OfertaForm({
  lojas,
  variantes,
  oferta,
}: {
  lojas: Loja[];
  variantes: Variante[];
  oferta?: OfertaAdmin;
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
  const [couponCode, setCouponCode] = useState(oferta?.couponCode ?? "");
  const [couponNote, setCouponNote] = useState(oferta?.couponNote ?? "");
  const [couponExpiresAt, setCouponExpiresAt] = useState(
    paraCampoDataHora(oferta?.couponExpiresAt),
  );
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const travada = oferta?.estado === "encerrada";
  const parcelamento =
    oferta?.installmentsMax && oferta?.installmentCents
      ? `${oferta.installmentsMax}x de ${moeda(oferta.installmentCents)}`
      : "não informado";
  const cupomInicial = {
    codigo: oferta?.couponCode ?? "",
    nota: oferta?.couponNote ?? "",
    validade: paraCampoDataHora(oferta?.couponExpiresAt),
  };

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErros({});
    setMensagem(null);
    const codigo = couponCode.trim();
    const nota = couponNote.trim();
    const validade = couponExpiresAt.trim();
    if (!codigo && validade && !oferta) {
      setErros({
        couponExpiresAt: ["Informe o código do cupom ou limpe a validade."],
      });
      setMensagem("Revise os campos destacados.");
      return;
    }
    const cupomIntacto =
      Boolean(oferta) &&
      couponCode === cupomInicial.codigo &&
      couponNote === cupomInicial.nota &&
      couponExpiresAt === cupomInicial.validade;
    const cupom = cupomIntacto
      ? {}
      : codigo
        ? {
            couponCode: codigo,
            couponNote: nota || null,
            couponExpiresAt: validade ? new Date(validade).toISOString() : null,
          }
        : oferta
          ? { couponCode: null, couponNote: null, couponExpiresAt: null }
          : {};
    iniciar(async () => {
      const entrada: EntradaEditarOferta = {
        ...(oferta ? { id: oferta.id, versao } : {}),
        varianteId,
        lojaId,
        anuncioRef,
        vendedorRef: vendedorRef.trim() || undefined,
        urlAfiliada,
        rotuloAfiliado,
        ...cupom,
      };
      const resultado = await salvarOferta(entrada);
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
            ? "Destino inválido para a loja ou cupom inconsistente. A URL precisa ser HTTPS e do host permitido, e a validade exige código."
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

      <fieldset className="fieldset">
        <legend>Cupom (opcional)</legend>
        <div className="grade-form">
          <div className="field">
            <label htmlFor="oferta-cupom-codigo">Código do cupom</label>
            <input
              id="oferta-cupom-codigo"
              className="input mono"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              disabled={travada}
              maxLength={80}
              aria-invalid={Boolean(erros.couponCode)}
            />
            <span className="field-dica">
              Até 80 caracteres. Limpar o código remove também a validade.
            </span>
            {erros.couponCode ? (
              <span className="field-erro">{erros.couponCode[0]}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="oferta-cupom-validade">Validade do cupom</label>
            <input
              id="oferta-cupom-validade"
              type="datetime-local"
              className="input"
              value={couponExpiresAt}
              onChange={(e) => setCouponExpiresAt(e.target.value)}
              disabled={travada}
              aria-invalid={Boolean(erros.couponExpiresAt)}
            />
            <span className="field-dica">
              Opcional, no horário local. Exige um código de cupom.
            </span>
            {erros.couponExpiresAt ? (
              <span className="field-erro">{erros.couponExpiresAt[0]}</span>
            ) : null}
          </div>
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="oferta-cupom-nota">Nota do cupom</label>
            <textarea
              id="oferta-cupom-nota"
              className="textarea"
              style={{ minHeight: 64 }}
              value={couponNote}
              onChange={(e) => setCouponNote(e.target.value)}
              disabled={travada}
              maxLength={500}
              aria-invalid={Boolean(erros.couponNote)}
            />
            <span className="field-dica">
              Até 500 caracteres, como compra mínima ou restrição.
            </span>
            {erros.couponNote ? (
              <span className="field-erro">{erros.couponNote[0]}</span>
            ) : null}
          </div>
        </div>
      </fieldset>

      {oferta ? (
        <fieldset className="fieldset">
          <legend>Leitura da oferta</legend>
          <div className="grade-form">
            <div className="field">
              <label htmlFor="oferta-disponibilidade">Disponibilidade</label>
              <input
                id="oferta-disponibilidade"
                className="input"
                value={rotuloDisponibilidade(oferta.availability)}
                readOnly
              />
            </div>
            <div className="field">
              <label htmlFor="oferta-parcelamento">Parcelamento</label>
              <input
                id="oferta-parcelamento"
                className="input"
                value={parcelamento}
                readOnly
              />
            </div>
            <div className="field">
              <label htmlFor="oferta-ultima-checagem">Última checagem</label>
              <input
                id="oferta-ultima-checagem"
                className="input"
                value={dataHora(oferta.lastCheckedAt)}
                readOnly
              />
            </div>
          </div>
          <p className="field-dica">
            Disponibilidade, parcelas e última checagem são somente leitura e não
            alteram o preço editorial.
          </p>
        </fieldset>
      ) : null}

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
