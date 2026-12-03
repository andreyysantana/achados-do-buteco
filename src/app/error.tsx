"use client";

import Link from "next/link";

import { Icone } from "@/components/icones";

export default function Erro({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="conteudo" className="container pagina">
      <div className="estado-erro" role="alert">
        <span className="vazio-icone" style={{ background: "transparent" }}>
          <Icone nome="alerta" size={20} />
        </span>
        <div className="pilha" style={{ gap: "var(--space-8)" }}>
          <h1 className="t-heading">Algo deu errado</h1>
          <p className="t-small muted">
            Não foi possível concluir esta página. Tente de novo; se persistir, o
            serviço pode estar temporariamente indisponível.
          </p>
          <div className="linha">
            <button type="button" className="btn btn-primario btn-sm" onClick={reset}>
              Tentar de novo
            </button>
            <Link href="/produtos" className="btn btn-secundario btn-sm">
              Ver catálogo
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
