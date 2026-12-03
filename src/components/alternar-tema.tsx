"use client";

import { Icone } from "./icones";

export function AlternarTema() {
  function alternar() {
    const raiz = document.documentElement;
    const atual =
      raiz.dataset.theme ??
      (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const proximo = atual === "dark" ? "light" : "dark";
    raiz.dataset.theme = proximo;
    try {
      localStorage.setItem("tema", proximo);
    } catch {
      /* armazenamento indisponível */
    }
  }

  return (
    <button
      type="button"
      className="btn btn-icone btn-sm"
      onClick={alternar}
      aria-label="Alternar tema"
      title="Alternar tema"
    >
      <span className="tema-icone-lua">
        <Icone nome="lua" />
      </span>
      <span className="tema-icone-sol">
        <Icone nome="sol" />
      </span>
    </button>
  );
}

export const scriptTema = `(function(){try{var t=localStorage.getItem("tema");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;
