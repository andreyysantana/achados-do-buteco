"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Icone } from "./icones";
import type { ItemBusca, ResultadoBusca } from "@/modules/busca/contrato";

const vazio: ResultadoBusca = { produtos: [], categorias: [], guias: [] };

type Estado = "inativo" | "carregando" | "ok" | "erro" | "limite";

function Grupo({
  titulo,
  itens,
}: {
  titulo: string;
  itens: ItemBusca[];
}) {
  if (!itens.length) return null;
  return (
    <section className="busca-grupo" aria-label={titulo}>
      <h2 className="t-caption muted">{titulo}</h2>
      <ul className="busca-lista">
        {itens.map((item) => (
          <li key={`${titulo}-${item.id}`}>
            <Link href={item.url} className="busca-item">
              <span className="t-small" style={{ fontWeight: 600 }}>
                {item.titulo}
              </span>
              <Icone nome="direita" size={14} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BuscaGlobal() {
  const router = useRouter();
  const caminho = usePathname();
  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const [resultado, setResultado] = useState<ResultadoBusca>(vazio);
  const [estado, setEstado] = useState<Estado>("inativo");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    setAberto(false);
  }, [caminho]);

  useEffect(() => {
    if (!aberto) return;
    function fechar(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        setAberto(false);
        gatilhoRef.current?.focus();
      }
    }
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [aberto]);

  useEffect(() => {
    const consulta = termo.trim();
    if (!aberto || !consulta) {
      setResultado(vazio);
      setEstado("inativo");
      return;
    }
    const controle = new AbortController();
    const timer = setTimeout(async () => {
      setEstado("carregando");
      try {
        const resposta = await fetch(`/api/busca?q=${encodeURIComponent(consulta)}`, {
          signal: controle.signal,
          headers: { accept: "application/json" },
        });
        if (resposta.status === 429) {
          setEstado("limite");
          return;
        }
        if (!resposta.ok) {
          setEstado("erro");
          return;
        }
        const dados = (await resposta.json()) as ResultadoBusca;
        setResultado(dados);
        setEstado("ok");
      } catch (erro) {
        if ((erro as Error).name !== "AbortError") setEstado("erro");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controle.abort();
    };
  }, [termo, aberto, tentativa]);

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const consulta = termo.trim();
    router.push(consulta ? `/produtos?q=${encodeURIComponent(consulta)}` : "/produtos");
    setAberto(false);
  }

  const total = resultado.produtos.length + resultado.categorias.length + resultado.guias.length;
  const temResultados = total > 0;

  return (
    <div className="busca-global">
      <button
        ref={gatilhoRef}
        type="button"
        className="btn btn-icone"
        aria-label={aberto ? "Fechar busca" : "Buscar no catálogo"}
        aria-expanded={aberto}
        aria-controls="busca-global-painel"
        onClick={() => setAberto((valor) => !valor)}
      >
        <Icone nome={aberto ? "x" : "busca"} />
      </button>

      {aberto ? (
        <div
          id="busca-global-painel"
          className="busca-global-painel"
          role="region"
          aria-label="Busca no catálogo"
        >
          <form action="/produtos" method="get" role="search" onSubmit={enviar}>
            <div className="busca-campo">
              <span className="busca-icone">
                <Icone nome="busca" size={16} />
              </span>
              <label htmlFor="busca-global" className="sr-only">
                Buscar produtos, categorias e guias
              </label>
              <input
                id="busca-global"
                name="q"
                type="search"
                className="input"
                placeholder="Produto, categoria ou guia"
                value={termo}
                onChange={(evento) => setTermo(evento.target.value)}
                autoComplete="off"
                autoFocus
                maxLength={120}
              />
            </div>
          </form>

          <span aria-live="polite" className="sr-only">
            {estado === "carregando"
              ? "Buscando…"
              : estado === "ok"
                ? `${total} ${total === 1 ? "resultado" : "resultados"}`
                : estado === "erro"
                  ? "Não foi possível buscar agora."
                  : estado === "limite"
                    ? "Muitas buscas. Aguarde um instante."
                    : ""}
          </span>

          <div className="busca-global-resultados">
            {estado === "inativo" ? (
              <p className="t-small subtle">Digite para buscar em produtos, categorias e guias.</p>
            ) : estado === "carregando" ? (
              <p className="t-small subtle" role="status">
                Buscando…
              </p>
            ) : estado === "erro" ? (
              <div className="pilha" style={{ gap: "var(--space-8)" }}>
                <p className="t-small" role="alert">
                  Não foi possível buscar agora.
                </p>
                <button
                  type="button"
                  className="btn btn-secundario btn-sm"
                  onClick={() => setTentativa((valor) => valor + 1)}
                >
                  Tentar de novo
                </button>
              </div>
            ) : estado === "limite" ? (
              <p className="t-small" role="status">
                Muitas buscas em pouco tempo. Aguarde um instante e tente de novo.
              </p>
            ) : temResultados ? (
              <>
                <Grupo titulo="Produtos" itens={resultado.produtos} />
                <Grupo titulo="Categorias" itens={resultado.categorias} />
                <Grupo titulo="Guias" itens={resultado.guias} />
                <Link
                  href={`/produtos?q=${encodeURIComponent(termo.trim())}`}
                  className="link t-small busca-ver-tudo"
                >
                  Ver todos os produtos para “{termo.trim()}”
                </Link>
              </>
            ) : (
              <p className="t-small subtle" role="status">
                Nada encontrado para “{termo.trim()}”.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
