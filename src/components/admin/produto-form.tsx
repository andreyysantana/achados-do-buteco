"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Icone } from "../icones";
import { Selo } from "../ui";
import type { EntradaEditarProduto } from "@/modules/catalogo/comandos";
import type { ProdutoAdmin } from "@/modules/moderacao";
import { salvarProduto } from "@/modules/moderacao/actions";

type Categoria = { id: string; nome: string; slug: string };

function textoAtributos(atributos: Record<string, string>): string {
  return Object.entries(atributos)
    .map(([chave, valor]) => `${chave}=${valor}`)
    .join("\n");
}

function parseAtributos(texto: string): Record<string, string> {
  const atributos: Record<string, string> = {};
  for (const linha of texto.split("\n")) {
    const indice = linha.indexOf("=");
    if (indice > 0) {
      const chave = linha.slice(0, indice).trim();
      const valor = linha.slice(indice + 1).trim();
      if (chave && valor) atributos[chave] = valor;
    }
  }
  return atributos;
}

function textoSpecs(specs: Record<string, string>): string {
  return Object.entries(specs)
    .map(([chave, valor]) => `${chave}=${valor}`)
    .join("\n");
}

function parseSpecs(texto: string): Record<string, string> {
  const specs: Record<string, string> = {};
  for (const linha of texto.split("\n")) {
    const indice = linha.indexOf("=");
    if (indice <= 0) continue;
    const chave = linha.slice(0, indice).trim();
    const valor = linha.slice(indice + 1).trim();
    if (chave) specs[chave] = valor;
  }
  return specs;
}

function textoLista(itens: string[]): string {
  return itens.join("\n");
}

function parseLista(texto: string): string[] {
  return texto
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean);
}

type LinhaVariante = { id?: string; nome: string; atributosTexto: string };

export function ProdutoForm({
  categorias,
  produto,
}: {
  categorias: Categoria[];
  produto?: ProdutoAdmin;
}) {
  const router = useRouter();
  const [versao, setVersao] = useState(produto?.versao);
  const [titulo, setTitulo] = useState(produto?.titulo ?? "");
  const [slug, setSlug] = useState(produto?.slug ?? "");
  const [categoriaId, setCategoriaId] = useState(
    produto?.categoriaId ?? categorias[0]?.id ?? "",
  );
  const [recomendacao, setRecomendacao] = useState(produto?.recomendacao ?? "");
  const [imagemUrl, setImagemUrl] = useState(produto?.imagemUrl ?? "");
  const [licencaImagem, setLicencaImagem] = useState(produto?.licencaImagem ?? "");
  const [editorialSummary, setEditorialSummary] = useState(
    produto?.editorialSummary ?? "",
  );
  const [specsTexto, setSpecsTexto] = useState(
    textoSpecs(produto?.specs ?? {}),
  );
  const [pros, setPros] = useState(textoLista(produto?.pros ?? []));
  const [contras, setContras] = useState(textoLista(produto?.contras ?? []));
  const [checks, setChecks] = useState(textoLista(produto?.checks ?? []));
  const [tags, setTags] = useState(textoLista(produto?.tags ?? []));
  const [estado, setEstado] = useState<"rascunho" | "publicado">(
    produto?.estado === "publicado" ? "publicado" : "rascunho",
  );
  const [variantes, setVariantes] = useState<LinhaVariante[]>(
    produto?.variantes.length
      ? produto.variantes.map((v) => ({
          id: v.id,
          nome: v.nome,
          atributosTexto: textoAtributos(v.atributos),
        }))
      : [{ nome: "", atributosTexto: "" }],
  );
  const [erros, setErros] = useState<Record<string, string[]>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function erroDe(campo: string): string | undefined {
    return erros[campo]?.[0];
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErros({});
    setMensagem(null);
    iniciar(async () => {
      const resumo = editorialSummary.trim();
      const entrada: EntradaEditarProduto = {
        ...(produto ? { id: produto.id, versao } : {}),
        categoriaId,
        titulo,
        slug,
        recomendacao,
        imagemUrl: imagemUrl.trim() || undefined,
        licencaImagem: licencaImagem.trim() || undefined,
        estado,
        editorialSummary: resumo ? resumo : produto ? null : undefined,
        specs: parseSpecs(specsTexto),
        pros: parseLista(pros),
        contras: parseLista(contras),
        checks: parseLista(checks),
        tags: parseLista(tags),
        variantes: variantes
          .filter((v) => v.nome.trim())
          .map((v) => ({
            ...(v.id ? { id: v.id } : {}),
            nome: v.nome,
            atributos: parseAtributos(v.atributosTexto),
          })),
      };
      const resultado = await salvarProduto(entrada);
      if (resultado.ok) {
        setVersao(resultado.data.versao);
        setMensagem("Produto salvo.");
        if (!produto) {
          router.push(`/admin/produtos/${resultado.data.id}`);
        } else {
          router.refresh();
        }
        return;
      }
      if (resultado.error.fields) setErros(resultado.error.fields);
      setMensagem(null);
      if (resultado.error.status === 409) {
        setMensagem("Conflito de versão: recarregue a página e tente novamente.");
      } else if (resultado.error.status === 403 || resultado.error.status === 401) {
        setMensagem("Sua sessão não permite salvar. Entre novamente.");
      } else if (resultado.error.status !== 400) {
        setMensagem("Não foi possível salvar o produto.");
      }
    });
  }

  return (
    <form onSubmit={enviar} noValidate className="pilha" style={{ gap: "var(--space-24)" }}>
      {mensagem ? (
        <div
          className={erros && Object.keys(erros).length ? "estado-erro" : "estado-aviso"}
          role="status"
        >
          <Icone nome={Object.keys(erros).length ? "alerta" : "check"} size={16} />
          <p className="t-small">{mensagem}</p>
        </div>
      ) : null}

      <fieldset className="form-card">
        <legend>Identidade</legend>
        <div className="grade-form">
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="produto-titulo">Título</label>
            <input
              id="produto-titulo"
              className="input"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={160}
              required
              aria-invalid={Boolean(erroDe("titulo"))}
            />
            {erroDe("titulo") ? <span className="field-erro">{erroDe("titulo")}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="produto-slug">Slug</label>
            <input
              id="produto-slug"
              className="input mono"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
              aria-invalid={Boolean(erroDe("slug"))}
            />
            {erroDe("slug") ? <span className="field-erro">{erroDe("slug")}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="produto-categoria">Categoria</label>
            <select
              id="produto-categoria"
              className="select"
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              required
            >
              {categorias.map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="produto-imagem">URL da imagem (HTTPS)</label>
            <input
              id="produto-imagem"
              type="url"
              className="input"
              value={imagemUrl}
              onChange={(e) => setImagemUrl(e.target.value)}
              placeholder="https://"
              aria-invalid={Boolean(erroDe("imagemUrl"))}
            />
            {erroDe("imagemUrl") ? (
              <span className="field-erro">{erroDe("imagemUrl")}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="produto-licenca">Licença / autorização da imagem</label>
            <input
              id="produto-licenca"
              className="input"
              value={licencaImagem}
              onChange={(e) => setLicencaImagem(e.target.value)}
              aria-invalid={Boolean(erroDe("licencaImagem"))}
            />
            {erroDe("licencaImagem") ? (
              <span className="field-erro">{erroDe("licencaImagem")}</span>
            ) : null}
          </div>
        </div>
      </fieldset>

      <fieldset className="form-card">
        <legend>Recomendação</legend>
        <div className="field">
          <label htmlFor="produto-recomendacao">Texto de recomendação</label>
          <textarea
            id="produto-recomendacao"
            className="textarea"
            value={recomendacao}
            onChange={(e) => setRecomendacao(e.target.value)}
            maxLength={2000}
            required
            aria-invalid={Boolean(erroDe("recomendacao"))}
          />
          {erroDe("recomendacao") ? (
            <span className="field-erro">{erroDe("recomendacao")}</span>
          ) : null}
        </div>
      </fieldset>

      <fieldset className="form-card">
        <legend>Conteúdo editorial</legend>
        <div className="grade-form">
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="produto-resumo">Resumo editorial</label>
            <textarea
              id="produto-resumo"
              className="textarea"
              style={{ minHeight: 72 }}
              value={editorialSummary}
              onChange={(e) => setEditorialSummary(e.target.value)}
              maxLength={1000}
              aria-invalid={Boolean(erroDe("editorialSummary"))}
            />
            <span className="field-dica">
              Até 1000 caracteres. Deixe em branco para remover o resumo.
            </span>
            {erroDe("editorialSummary") ? (
              <span className="field-erro">{erroDe("editorialSummary")}</span>
            ) : null}
          </div>

          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="produto-specs">Especificações</label>
            <textarea
              id="produto-specs"
              className="textarea mono"
              style={{ minHeight: 96 }}
              value={specsTexto}
              onChange={(e) => setSpecsTexto(e.target.value)}
              aria-invalid={Boolean(erroDe("specs"))}
            />
            <span className="field-dica">
              Uma por linha no formato <span className="mono">chave=valor</span>. Até 40
              itens; chave até 60 e valor até 200 caracteres. Deixe em branco para
              limpar.
            </span>
            {erroDe("specs") ? (
              <span className="field-erro">{erroDe("specs")}</span>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="produto-pros">Prós</label>
            <textarea
              id="produto-pros"
              className="textarea"
              style={{ minHeight: 96 }}
              value={pros}
              onChange={(e) => setPros(e.target.value)}
              aria-invalid={Boolean(erroDe("pros"))}
            />
            <span className="field-dica">
              Um por linha, até 12 itens de 240 caracteres.
            </span>
            {erroDe("pros") ? <span className="field-erro">{erroDe("pros")}</span> : null}
          </div>
          <div className="field">
            <label htmlFor="produto-contras">Contras</label>
            <textarea
              id="produto-contras"
              className="textarea"
              style={{ minHeight: 96 }}
              value={contras}
              onChange={(e) => setContras(e.target.value)}
              aria-invalid={Boolean(erroDe("contras"))}
            />
            <span className="field-dica">
              Um por linha, até 12 itens de 240 caracteres.
            </span>
            {erroDe("contras") ? (
              <span className="field-erro">{erroDe("contras")}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="produto-checks">Pontos a conferir</label>
            <textarea
              id="produto-checks"
              className="textarea"
              style={{ minHeight: 96 }}
              value={checks}
              onChange={(e) => setChecks(e.target.value)}
              aria-invalid={Boolean(erroDe("checks"))}
            />
            <span className="field-dica">
              Um por linha, até 12 itens de 240 caracteres.
            </span>
            {erroDe("checks") ? (
              <span className="field-erro">{erroDe("checks")}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="produto-tags">Tags</label>
            <textarea
              id="produto-tags"
              className="textarea mono"
              style={{ minHeight: 96 }}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              aria-invalid={Boolean(erroDe("tags"))}
            />
            <span className="field-dica">
              Uma por linha, em slug (minúsculas e hífen), até 12 tags de 40
              caracteres.
            </span>
            {erroDe("tags") ? <span className="field-erro">{erroDe("tags")}</span> : null}
          </div>
        </div>
      </fieldset>

      <fieldset className="form-card">
        <legend>Variantes</legend>
        <p className="t-caption subtle" style={{ marginBottom: "var(--space-12)" }}>
          Atributos no formato <span className="mono">chave=valor</span>, um por linha.
          Variantes usadas em ofertas não podem ser removidas.
        </p>
        {variantes.map((variante, indice) => (
          <div key={indice} className="repetidor-linha">
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={`variante-nome-${indice}`}>Nome da variante</label>
              <input
                id={`variante-nome-${indice}`}
                className="input"
                value={variante.nome}
                onChange={(e) => {
                  const copia = [...variantes];
                  copia[indice] = { ...copia[indice], nome: e.target.value };
                  setVariantes(copia);
                }}
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor={`variante-atributos-${indice}`}>Atributos</label>
              <textarea
                id={`variante-atributos-${indice}`}
                className="textarea"
                style={{ minHeight: 38 }}
                value={variante.atributosTexto}
                onChange={(e) => {
                  const copia = [...variantes];
                  copia[indice] = { ...copia[indice], atributosTexto: e.target.value };
                  setVariantes(copia);
                }}
              />
            </div>
            <button
              type="button"
              className="btn btn-fantasma btn-sm"
              aria-label={`Remover variante ${indice + 1}`}
              onClick={() => setVariantes(variantes.filter((_, i) => i !== indice))}
            >
              <Icone nome="x" size={14} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secundario btn-sm"
          onClick={() =>
            setVariantes([...variantes, { nome: "", atributosTexto: "" }])
          }
        >
          <Icone nome="mais" size={14} /> Adicionar variante
        </button>
      </fieldset>

      <fieldset className="form-card">
        <legend>Publicação</legend>
        <div className="linha" style={{ justifyContent: "space-between" }}>
          <div className="field" style={{ marginBottom: 0, minWidth: 200 }}>
            <label htmlFor="produto-estado">Estado</label>
            <select
              id="produto-estado"
              className="select"
              value={estado}
              onChange={(e) => setEstado(e.target.value as "rascunho" | "publicado")}
            >
              <option value="rascunho">Rascunho</option>
              <option value="publicado">Publicado</option>
            </select>
          </div>
          {produto ? (
            <Selo tom="info">versão {versao}</Selo>
          ) : (
            <Selo tom="aviso">novo produto</Selo>
          )}
        </div>
      </fieldset>

      <div className="acao-form">
        <button
          type="submit"
          className="btn btn-primario"
          disabled={pendente}
          aria-busy={pendente}
        >
          {pendente ? "Salvando…" : "Salvar produto"}
        </button>
        <Link href="/admin/produtos" className="btn btn-secundario">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
