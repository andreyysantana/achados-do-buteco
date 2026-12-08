"use client";

import { useId, useRef, type ReactNode } from "react";

import { Icone, type NomeIcone } from "./icones";

export function Dialogo({
  rotuloGatilho,
  titulo,
  descricao,
  children,
  variante = "secundario",
  icone,
  rotuloAcessivel,
}: {
  rotuloGatilho: string;
  titulo: string;
  descricao?: string;
  children: ReactNode;
  variante?: "primario" | "secundario" | "fantasma" | "destrutivo";
  icone?: NomeIcone;
  rotuloAcessivel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const fechar = () => ref.current?.close();

  return (
    <>
      <button
        type="button"
        className={`btn btn-${variante} btn-sm`}
        onClick={() => ref.current?.showModal()}
        aria-label={rotuloAcessivel}
      >
        {icone ? <Icone nome={icone} size={14} /> : null}
        {rotuloGatilho}
      </button>
      <dialog
        ref={ref}
        className="dialogo"
        aria-labelledby={`${id}-titulo`}
        aria-describedby={descricao ? `${id}-descricao` : undefined}
        onClick={(evento) => {
          if (evento.target === ref.current) fechar();
        }}
      >
        <h2 id={`${id}-titulo`} className="dialogo-titulo">
          {titulo}
        </h2>
        {descricao ? (
          <p id={`${id}-descricao`} className="dialogo-texto">
            {descricao}
          </p>
        ) : null}
        {children}
        <div className="linha mt-16" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-fantasma btn-sm" onClick={fechar}>
            Fechar
          </button>
        </div>
      </dialog>
    </>
  );
}
