import Link from "next/link";
import { notFound } from "next/navigation";

import { ProdutoForm } from "@/components/admin/produto-form";
import { EstadoAcesso, EstadoErro } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { adminProduto } from "@/modules/moderacao";

type Params = Promise<{ id: string }>;

export const metadata = { title: "Editar produto" };

export default async function AdminProdutoPage({ params }: { params: Params }) {
  const { id } = await params;
  const resultado = await tentar(() => adminProduto(id));

  if (!resultado.ok) {
    if (resultado.status === 404) notFound();
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Editar produto</h1>
        <div className="mt-24">
          {resultado.tipo === "erro" ? (
            <EstadoErro
              acao={
                <Link href="/admin/produtos" className="btn btn-secundario btn-sm">
                  Voltar à lista
                </Link>
              }
            />
          ) : (
            <EstadoAcesso
              tipo={resultado.tipo}
              retorno={`/admin/produtos/${id}`}
            />
          )}
        </div>
      </main>
    );
  }

  const dados = resultado.data;

  return (
    <main id="conteudo-admin">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/admin/produtos">Produtos</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{dados.titulo}</span>
      </nav>
      <h1 className="t-display">Editar produto</h1>
      <div className="mt-24">
        <ProdutoForm categorias={dados.categorias} produto={dados} />
      </div>
    </main>
  );
}
