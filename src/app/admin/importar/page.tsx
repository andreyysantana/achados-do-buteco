import Link from "next/link";

import { ImportarForm } from "@/components/admin/importar-form";
import { Icone } from "@/components/icones";
import { EstadoAcesso, EstadoErro, Vazio } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { adminOfertas } from "@/modules/moderacao";

export const metadata = { title: "Importar" };

export default async function AdminImportarPage() {
  const resultado = await tentar(() => adminOfertas({ pagina: 1 }));

  if (!resultado.ok) {
    return (
      <main id="conteudo-admin">
        <h1 className="t-display">Importar anúncio</h1>
        <div className="mt-24">
          {resultado.tipo === "erro" ? (
            <EstadoErro />
          ) : (
            <EstadoAcesso tipo={resultado.tipo} retorno="/admin/importar" />
          )}
        </div>
      </main>
    );
  }

  const lojas = resultado.data.lojas
    .filter((loja) => loja.ativa)
    .map(({ id, nome }) => ({ id, nome }));

  return (
    <main id="conteudo-admin">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/admin">Admin</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Importar</span>
      </nav>
      <h1 className="t-display">Importar anúncio</h1>
      <p className="t-small muted mt-8">
        Cole a URL de um anúncio para criar um rascunho de produto a partir dos
        dados extraídos.
      </p>

      <div className="mt-24">
        {lojas.length ? (
          <ImportarForm lojas={lojas} />
        ) : (
          <Vazio icone="loja" titulo="Nenhuma loja ativa para importar">
            Ative uma loja e configure o perfil de importação no servidor antes
            de importar anúncios.
          </Vazio>
        )}
      </div>

      <section className="secao" aria-labelledby="titulo-importar-ajuda">
        <h2 id="titulo-importar-ajuda" className="t-title">
          O que acontece depois
        </h2>
        <ul className="pontos-conferir t-small mt-8">
          <li>
            O rascunho é criado com título, variante e fatos verificáveis da
            página.
          </li>
          <li>
            A recomendação editorial fica pendente de revisão; revise antes de
            publicar.
          </li>
          <li>
            Nenhuma importação gera preço, cupom ou licença automaticamente.
          </li>
          <li>
            Se já houver uma importação em andamento para a mesma URL, o job
            existente é reutilizado.
          </li>
        </ul>
        <p className="t-caption subtle mt-8">
          <Icone nome="info" size={14} /> Importar exige sessão de moderação e
          respeita o limite de submissões por conta.
        </p>
      </section>
    </main>
  );
}
