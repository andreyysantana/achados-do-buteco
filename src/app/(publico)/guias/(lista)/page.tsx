import { CartaoGuia } from "@/components/cartao-guia";
import { BotaoLink, EstadoErro, Paginacao, Vazio } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { listarGuias } from "@/modules/guias";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

export const metadata = {
  title: "Guias",
  description:
    "Recomendações editoriais do Buteco dos Devs organizadas por necessidade de compra.",
};

export default async function GuiasPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const resultado = await tentar(() => listarGuias({ pagina }));

  return (
    <main id="conteudo" className="container pagina">
      <div className="topo-lista">
        <div>
          <h1 className="t-display">Guias</h1>
          <p className="t-small muted mt-8">
            Recomendações editoriais que respondem uma necessidade de compra, com
            os produtos citados em ordem de prioridade.
          </p>
        </div>
      </div>

      {!resultado.ok ? (
        <EstadoErro
          titulo="Não foi possível carregar os guias"
          acao={
            <BotaoLink href="/guias" variante="secundario" tamanho="sm">
              Tentar de novo
            </BotaoLink>
          }
        />
      ) : resultado.data.itens.length ? (
        <>
          <ul className="lista-guias">
            {resultado.data.itens.map((guia) => (
              <li key={guia.id}>
                <CartaoGuia guia={guia} />
              </li>
            ))}
          </ul>
          <Paginacao
            base="/guias"
            pagina={resultado.data.pagina}
            total={resultado.data.total}
          />
        </>
      ) : (
        <Vazio icone="grafico" titulo="Nenhum guia publicado ainda">
          Assim que a curadoria publicar um guia, ele aparece aqui.
        </Vazio>
      )}
    </main>
  );
}
