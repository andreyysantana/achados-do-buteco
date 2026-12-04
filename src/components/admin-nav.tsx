"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icone, type NomeIcone } from "./icones";

const itens: Array<{ href: string; rotulo: string; icone: NomeIcone }> = [
  { href: "/admin", rotulo: "Visão geral", icone: "grafico" },
  { href: "/admin/produtos", rotulo: "Produtos", icone: "caixa" },
  { href: "/admin/importar", rotulo: "Importar", icone: "brilho" },
  { href: "/admin/ofertas", rotulo: "Ofertas", icone: "loja" },
  { href: "/admin/guias", rotulo: "Guias", icone: "editar" },
  { href: "/admin/revisao", rotulo: "Revisão", icone: "alerta" },
];

export function AdminNav({ pendentes }: { pendentes?: number }) {
  const caminho = usePathname();
  const ativo = (href: string) =>
    href === "/admin" ? caminho === "/admin" : caminho.startsWith(href);

  return (
    <nav aria-label="Admin">
      {itens.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="admin-link"
          aria-current={ativo(item.href) ? "page" : undefined}
        >
          <Icone nome={item.icone} />
          <span>{item.rotulo}</span>
          {item.href === "/admin/revisao" && pendentes ? (
            <span
              className="contador-badge"
              aria-label={`${pendentes} pendentes`}
              style={{ marginLeft: "auto" }}
            >
              {pendentes}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
