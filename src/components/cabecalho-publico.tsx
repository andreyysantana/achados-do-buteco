"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { AlternarTema } from "./alternar-tema";
import { BuscaGlobal } from "./busca-global";
import { Icone } from "./icones";
import { Sair } from "./sair";
import { iniciais } from "@/lib/formato";

const links = [
  { href: "/produtos", rotulo: "Produtos" },
  { href: "/montagem", rotulo: "Montagem" },
  { href: "/guias", rotulo: "Guias" },
];

function AvatarUsuario({
  nome,
  imagem,
  tamanho,
}: {
  nome?: string | null;
  imagem?: string | null;
  tamanho: number;
}) {
  const [falhou, setFalhou] = useState(false);
  const estilo = { width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.45) };
  if (imagem && !falhou) {
    return (
      // Avatar do Discord: host/CDN varia e a URL exige referrerPolicy
      // "no-referrer" com fallback local (iniciais) em caso de erro — algo que
      // next/image não cobre sem remotePatterns frágeis. Mantemos <img> nativo.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className="avatar avatar-imagem"
        src={imagem}
        alt=""
        width={tamanho}
        height={tamanho}
        style={estilo}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFalhou(true)}
      />
    );
  }
  return (
    <span className="avatar" style={estilo} aria-hidden="true">
      {iniciais(nome ?? "Membro")}
    </span>
  );
}

export function CabecalhoPublico({
  logado,
  nome,
  imagem,
}: {
  logado: boolean;
  nome?: string | null;
  imagem?: string | null;
}) {
  const caminho = usePathname();
  const [menuAberto, setMenuAberto] = useState(false);

  useEffect(() => {
    setMenuAberto(false);
  }, [caminho]);

  useEffect(() => {
    if (!menuAberto) return;
    function fechar(evento: KeyboardEvent) {
      if (evento.key === "Escape") setMenuAberto(false);
    }
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, [menuAberto]);

  const ativo = (href: string) =>
    caminho === href || caminho.startsWith(`${href}/`) ? "page" : undefined;

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <Link href="/" className="marca marca-publica" aria-label="Achados do Buteco — início">
          <Image
            src="/brand/achados-do-buteco-2d.webp"
            alt=""
            width={48}
            height={48}
            className="marca-publica-icone"
            loading="eager"
          />
          <span>
            Achados do <span className="marca-publica-destaque">Buteco</span>
          </span>
        </Link>

        <nav className="nav-principal" aria-label="Navegação principal">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="nav-link"
              aria-current={ativo(link.href)}
            >
              {link.rotulo}
            </Link>
          ))}
        </nav>

        <div className="header-acoes">
          <BuscaGlobal />
          <span className="desktop-apenas">
            <AlternarTema />
          </span>

          {logado ? (
            <>
              <Link
                href="/minha-area"
                className="btn btn-secundario btn-sm desktop-apenas"
                aria-label={`Minha área de ${nome ?? "membro"}`}
              >
                <AvatarUsuario nome={nome} imagem={imagem} tamanho={24} />
                Minha área
              </Link>
              <Sair
                className="btn btn-secundario btn-sm"
                containerClassName="desktop-apenas"
                icone
              />
            </>
          ) : (
            <Link href="/entrar" className="btn btn-secundario btn-sm desktop-apenas">
              Entrar
            </Link>
          )}

          <button
            type="button"
            className="btn btn-icone menu-botao"
            aria-label={menuAberto ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuAberto}
            aria-controls="menu-mobile"
            onClick={() => setMenuAberto((valor) => !valor)}
          >
            <Icone nome={menuAberto ? "x" : "menu"} />
          </button>
        </div>
      </div>

      <div
        id="menu-mobile"
        className="drawer"
        data-aberto={menuAberto ? "true" : "false"}
      >
        <nav aria-label="Menu principal">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="nav-link"
              aria-current={ativo(link.href)}
            >
              {link.rotulo}
            </Link>
          ))}
          <Link href="/privacidade" className="nav-link">
            Privacidade
          </Link>
          {logado ? (
            <>
              <Link href="/minha-area" className="nav-link">
                <AvatarUsuario nome={nome} imagem={imagem} tamanho={22} />
                Minha área
              </Link>
              <Sair
                className="btn btn-secundario btn-bloco"
                containerClassName="sair-bloco"
                icone
              />
            </>
          ) : (
            <Link href="/entrar" className="nav-link">
              Entrar
            </Link>
          )}
        </nav>
        <div className="linha mt-16">
          <AlternarTema />
          <span className="t-small muted">Tema claro/escuro</span>
        </div>
      </div>
    </header>
  );
}
