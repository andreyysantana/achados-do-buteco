"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Icone } from "./icones";

type Opcao = { slug: string; nome: string };

export function FiltrosProdutos({
  categorias,
  lojas,
  inicial,
  total,
}: {
  categorias: Opcao[];
  lojas: Opcao[];
  inicial: { q: string; categoria: string; loja: string };
  total: number;
}) {
  const router = useRouter();
  const [q, setQ] = useState(inicial.q);
  const [categoria, setCategoria] = useState(inicial.categoria);
  const [loja, setLoja] = useState(inicial.loja);
  const [drawer, setDrawer] = useState(false);
  const primeiroRender = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setQ(inicial.q);
    setCategoria(inicial.categoria);
    setLoja(inicial.loja);
  }, [inicial.q, inicial.categoria, inicial.loja]);

  function urlPara(valores: { q?: string; categoria?: string; loja?: string }) {
    const params = new URLSearchParams();
    const termo = valores.q ?? q;
    const cat = valores.categoria ?? categoria;
    const lojaAtual = valores.loja ?? loja;
    if (termo.trim()) params.set("q", termo.trim());
    if (cat) params.set("categoria", cat);
    if (lojaAtual) params.set("loja", lojaAtual);
    const query = params.toString();
    return query ? `/produtos?${query}` : "/produtos";
  }

  function navegar(valores: { q?: string; categoria?: string; loja?: string }) {
    router.replace(urlPara(valores));
  }

  useEffect(() => {
    if (primeiroRender.current) {
      primeiroRender.current = false;
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => navegar({}), 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const ativos = [
    categoria
      ? {
          rotulo: `Categoria: ${categorias.find((c) => c.slug === categoria)?.nome ?? categoria}`,
          href: urlPara({ categoria: "" }),
        }
      : null,
    loja
      ? {
          rotulo: `Loja: ${lojas.find((l) => l.slug === loja)?.nome ?? loja}`,
          href: urlPara({ loja: "" }),
        }
      : null,
    q.trim()
      ? { rotulo: `Busca: “${q.trim()}”`, href: urlPara({ q: "" }) }
      : null,
  ].filter(Boolean) as Array<{ rotulo: string; href: string }>;

  const limpar = "/produtos";

  return (
    <div>
      <form
        className="barra-filtros"
        role="search"
        action="/produtos"
        method="get"
        onSubmit={(evento) => {
          evento.preventDefault();
          router.push(urlPara({}));
        }}
      >
        <div className="busca-campo">
          <span className="busca-icone">
            <Icone nome="busca" size={16} />
          </span>
          <label htmlFor="filtro-q" className="sr-only">
            Buscar por nome ou modelo
          </label>
          <input
            id="filtro-q"
            name="q"
            type="search"
            className="input"
            placeholder="Nome ou modelo"
            value={q}
            onChange={(evento) => setQ(evento.target.value)}
            autoComplete="off"
          />
        </div>

        <button
          type="button"
          className="btn btn-secundario filtro-mobile"
          aria-expanded={drawer}
          aria-controls="filtros-catalogo"
          onClick={() => setDrawer((valor) => !valor)}
        >
          <Icone nome="filtro" size={14} />
          Filtros{ativos.length ? ` (${ativos.length})` : ""}
        </button>

        <div
          id="filtros-catalogo"
          className="filtros-drawer"
          data-aberto={drawer ? "true" : "false"}
        >
          <div className="field">
            <label htmlFor="filtro-categoria">Categoria</label>
            <select
              id="filtro-categoria"
              name="categoria"
              className="select"
              value={categoria}
              onChange={(evento) => {
                setCategoria(evento.target.value);
                navegar({ categoria: evento.target.value });
              }}
            >
              <option value="">Todas</option>
              {categorias.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="filtro-loja">Loja</label>
            <select
              id="filtro-loja"
              name="loja"
              className="select"
              value={loja}
              onChange={(evento) => {
                setLoja(evento.target.value);
                navegar({ loja: evento.target.value });
              }}
            >
              <option value="">Todas</option>
              {lojas.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.nome}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-secundario">
            Aplicar
          </button>
        </div>
      </form>

      <p className="contagem-resultados" aria-live="polite">
        {total} {total === 1 ? "produto" : "produtos"}
        {ativos.length ? " com os filtros aplicados" : " publicados"}
      </p>

      {ativos.length ? (
        <div className="chips-aplicados" role="group" aria-label="Filtros aplicados">
          {ativos.map((item) => (
            <Link key={item.rotulo} href={item.href} className="chip chip-remover">
              {item.rotulo}
              <Icone nome="x" size={12} titulo="Remover filtro" />
            </Link>
          ))}
          <Link href={limpar} className="chip">
            Limpar filtros
          </Link>
        </div>
      ) : null}
    </div>
  );
}
