import Link from "next/link";
import type { ReactNode } from "react";

import { AdminNav } from "@/components/admin-nav";
import { AlternarTema } from "@/components/alternar-tema";
import { Icone, Logo } from "@/components/icones";
import { tentar } from "@/lib/acesso";
import { adminDashboard } from "@/modules/moderacao";

export const metadata = {
  title: {
    default: "Moderação",
    template: "%s | Admin · Achados do Buteco",
  },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const painel = await tentar(() => adminDashboard());
  const pendentes = painel.ok
    ? painel.data.sugestoesPendentes +
      painel.data.avisosPendentes +
      painel.data.ofertasEmRevisao
    : undefined;

  return (
    <div className="admin-shell">
      <a href="#conteudo-admin" className="skip-link">
        Pular para o conteúdo
      </a>
      <aside className="admin-rail">
        <Link href="/admin" className="marca" aria-label="Admin do Achados do Buteco">
          <span className="marca-icone">
            <Logo size={28} />
          </span>
          Buteco · Admin
        </Link>
        <AdminNav pendentes={pendentes} />
        <div className="admin-rail-rodape pilha" style={{ gap: "var(--space-8)" }}>
          <Link href="/" className="admin-link">
            <Icone nome="externo" />
            Ver site
          </Link>
          <div className="linha" style={{ padding: "0 var(--space-12)" }}>
            <AlternarTema />
            <span className="t-caption subtle">Tema</span>
          </div>
        </div>
      </aside>
      <div>
        <header className="admin-topo">
          <span className="t-heading">Moderação</span>
          <span className="espaco" />
          {pendentes ? (
            <Link href="/admin/revisao" className="tag tag-aviso">
              <Icone nome="alerta" size={12} />
              {pendentes} pendentes
            </Link>
          ) : null}
          <span className="t-caption subtle desktop-apenas">
            <Icone nome="usuario" size={14} />
          </span>
        </header>
        <div className="admin-conteudo">{children}</div>
      </div>
    </div>
  );
}
