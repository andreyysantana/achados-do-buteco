import Link from "next/link";

import { Logo } from "./icones";

export function RodapePublico({
  conviteUrl,
  ano,
  demo,
}: {
  conviteUrl: string | null;
  ano: number;
  demo: boolean;
}) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grade">
          <div className="pilha" style={{ gap: "var(--space-8)" }}>
            <Link href="/" className="marca" aria-label="Achados do Buteco — início">
              <span className="marca-icone">
                <Logo size={28} />
              </span>
              Achados do Buteco
            </Link>
            <p className="t-small muted" style={{ maxWidth: "42ch" }}>
              Recomendações de compra da comunidade Buteco dos Devs. Curadoria
              independente, ofertas conferidas e histórico de preço quando a fonte
              autoriza.
            </p>
          </div>
          <nav aria-label="Catálogo" className="pilha" style={{ gap: "var(--space-4)" }}>
            <span className="t-caption muted">Catálogo</span>
            <Link href="/produtos" className="t-small">
              Produtos
            </Link>
            <Link href="/guias" className="t-small">
              Guias
            </Link>
            <Link href="/minha-area" className="t-small">
              Minha área
            </Link>
          </nav>
          <nav aria-label="Informações" className="pilha" style={{ gap: "var(--space-4)" }}>
            <span className="t-caption muted">Informações</span>
            <Link href="/privacidade" className="t-small">
              Privacidade
            </Link>
            {conviteUrl ? (
              <a
                href={conviteUrl}
                className="t-small"
                target="_blank"
                rel="noopener"
              >
                Discord do Buteco
              </a>
            ) : null}
          </nav>
        </div>
        <p className="t-caption mt-24" style={{ color: "var(--text-subtle)" }}>
          Este site usa links de afiliado. Podemos receber uma comissão por compras
          feitas pelos links, sem custo extra para você. Isso não altera a
          recomendação editorial.
        </p>
        <div className="footer-rodape">
          <span>
            © {ano} Achados do Buteco. Todos os direitos reservados.
          </span>
          {demo ? (
            <span className="tag tag-aviso">dados de demonstração</span>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
