"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Icone } from "../icones";
import { Selo } from "../ui";
import { salvarGuia } from "@/modules/moderacao/actions";

type ProdutoOpcao = { id: string; titulo: string; estado: string };

export type GuiaEdicao = {
  id: string;
  versao: number;
  estado: "rascunho" | "publicado";
  titulo: string;
  slug: string;
  resumo: string;
  conteudo: string;
  destaque: boolean;
  itens: Array<{ produtoId: string; posicao: number; nota: string | null }>;
};

type LinhaItem = { produtoId: string; posicao: number; nota: string };

export function GuiaForm({
  produtos,
  guia,
}: {
  produtos: ProdutoOpcao[];
  guia?: GuiaEdicao;
}) {
  const router = useRouter();
  const [versao, setVersao] = useState(guia?.versao);
  const [titulo, setTitulo] = useState(guia?.titulo ?? "");
  const [slug, setSlug] = useState(guia?.slug ?? "");
  const [resumo, setResumo] = useState(guia?.resumo ?? "");
  const [conteudo, setConteudo] = useState(guia?.conteudo ?? "");
  const [estado, setEstado] = useState<"rascunho" | "publicado">(
    guia?.estado ?? "rascunho",
  );
  const [destaque, setDestaque] = useState(guia?.destaque ?? false);
  const [itens, setItens] = useState<LinhaItem[]>(
    guia?.itens.length
      ? guia.itens.map((item) => ({
          produtoId: item.produtoId,
          posicao: item.posicao,
          nota: item.nota ?? "",
        }))
      : [],
  );
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErros({});
    setMensagem(null);
    iniciar(async () => {
      const resultado = await salvarGuia({
        ...(guia ? { id: guia.id, versao } : {}),
        titulo,
        slug,
        resumo,
        conteudo,
        estado,
        destaque,
        itens: itens
          .filter((item) => item.produtoId)
          .map((item) => ({
            produtoId: item.produtoId,
            posicao: Number(item.posicao) || 1,
            nota: item.nota.trim() || undefined,
          })),
      });
      if (resultado.ok) {
        setVersao(resultado.data.versao);
        setMensagem("Guia salvo.");
        if (!guia) router.push(`/admin/guias?id=${resultado.data.id}`);
        else router.refresh();
        return;
      }
      if (resultado.error.fields) setErros(resultado.error.fields);
      setMensagem(
        resultado.error.status === 409
          ? "Conflito de versão, posições repetidas ou slug publicado imutável."
          : resultado.error.status === 422
            ? "Destaque exige guia publicado; confira produtos e posições."
            : resultado.error.status === 400
              ? "Revise os campos destacados."
              : "Não foi possível salvar o guia.",
      );
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="pilha" style={{ gap: "var(--space-24)" }}>
      {guia ? (
        <div className="linha" style={{ justifyContent: "space-between" }}>
          <Selo tom={guia.estado === "publicado" ? "sucesso" : "neutra"}>
            {guia.estado}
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

      <fieldset className="form-card">
        <legend>Conteúdo editorial</legend>
        <div className="grade-form">
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="guia-titulo">Título</label>
            <input
              id="guia-titulo"
              className="input"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={160}
              required
              aria-invalid={Boolean(erros.titulo)}
            />
          </div>
          <div className="field">
            <label htmlFor="guia-slug">Slug</label>
            <input
              id="guia-slug"
              className="input mono"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
              aria-invalid={Boolean(erros.slug)}
            />
          </div>
          <div className="field">
            <label htmlFor="guia-estado">Estado</label>
            <select
              id="guia-estado"
              className="select"
              value={estado}
              onChange={(e) => setEstado(e.target.value as "rascunho" | "publicado")}
            >
              <option value="rascunho">Rascunho</option>
              <option value="publicado">Publicado</option>
            </select>
          </div>
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="guia-resumo">Resumo</label>
            <textarea
              id="guia-resumo"
              className="textarea"
              style={{ minHeight: 72 }}
              value={resumo}
              onChange={(e) => setResumo(e.target.value)}
              maxLength={2000}
              required
            />
          </div>
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="guia-conteudo">Conteúdo</label>
            <textarea
              id="guia-conteudo"
              className="textarea"
              style={{ minHeight: 180 }}
              value={conteudo}
              onChange={(e) => setConteudo(e.target.value)}
              maxLength={50000}
              required
            />
            <span className="field-dica">
              Texto simples, parágrafos separados por linha em branco. Sem HTML.
            </span>
          </div>
          <label className="linha t-small" style={{ gap: 8 }}>
            <input
              type="checkbox"
              checked={destaque}
              onChange={(e) => setDestaque(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            Guia em destaque (exige estado publicado, no máximo um)
          </label>
        </div>
      </fieldset>

      <fieldset className="form-card">
        <legend>Produtos do guia</legend>
        <p className="t-caption subtle" style={{ marginBottom: "var(--space-12)" }}>
          Posições inteiras e únicas. Produtos não podem se repetir.
        </p>
        {itens.map((item, indice) => (
          <div key={indice} className="repetidor-linha" style={{ gridTemplateColumns: "2fr 1fr 2fr auto" }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={`item-produto-${indice}`}>Produto</label>
              <select
                id={`item-produto-${indice}`}
                className="select"
                value={item.produtoId}
                onChange={(e) => {
                  const copia = [...itens];
                  copia[indice] = { ...copia[indice], produtoId: e.target.value };
                  setItens(copia);
                }}
              >
                <option value="">Selecione…</option>
                {produtos.map((produto) => (
                  <option key={produto.id} value={produto.id}>
                    {produto.titulo} ({produto.estado})
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={`item-posicao-${indice}`}>Posição</label>
              <input
                id={`item-posicao-${indice}`}
                type="number"
                min={1}
                className="input mono"
                value={item.posicao}
                onChange={(e) => {
                  const copia = [...itens];
                  copia[indice] = { ...copia[indice], posicao: Number(e.target.value) };
                  setItens(copia);
                }}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={`item-nota-${indice}`}>Nota (opcional)</label>
              <input
                id={`item-nota-${indice}`}
                className="input"
                value={item.nota}
                onChange={(e) => {
                  const copia = [...itens];
                  copia[indice] = { ...copia[indice], nota: e.target.value };
                  setItens(copia);
                }}
              />
            </div>
            <button
              type="button"
              className="btn btn-fantasma btn-sm"
              aria-label={`Remover produto ${indice + 1}`}
              onClick={() => setItens(itens.filter((_, i) => i !== indice))}
            >
              <Icone nome="x" size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secundario btn-sm"
          onClick={() =>
            setItens([
              ...itens,
              { produtoId: "", posicao: itens.length + 1, nota: "" },
            ])
          }
        >
          <Icone nome="mais" size={14} /> Adicionar produto
        </button>
      </fieldset>

      <div className="acao-form">
        <button
          type="submit"
          className="btn btn-primario"
          disabled={pendente}
          aria-busy={pendente}
        >
          {pendente ? "Salvando…" : "Salvar guia"}
        </button>
        <Link href="/admin/guias" className="btn btn-secundario">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
