import Link from "next/link";

import { ProdutoForm } from "@/components/admin/produto-form";
import { EstadoAcesso, EstadoErro } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { adminCategorias } from "@/modules/moderacao";

export const metadata = { title: "Novo produto" };

export default async function AdminNovoProdutoPage() {
  const resultado = await tentar(() => adminCategorias());

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <nav className="breadcrumb">
          <Link href="/admin/produtos">Produtos</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Novo</span>
        </nav>
        <h1 className="t-display">Novo produto</h1>
        <div className="mt-24">
          {resultado.tipo === "erro" ? (
            <EstadoErro />
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno="/admin/produtos/novo" />
          )}
        </div>
      </main>
    );
  }

  return (
    <main id="conteudo-admin">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/admin/produtos">Produtos</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Novo</span>
      </nav>
      <h1 className="t-display">Novo produto</h1>
      <p className="t-small muted mt-8">
        Salve como rascunho e publique quando houver ao menos uma variante.
      </p>
      <div className="mt-24">
        <ProdutoForm categorias={resultado.data} />
      </div>
    </main>
  );
}
