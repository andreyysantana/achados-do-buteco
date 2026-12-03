import { Esqueleto, GradeEsqueleto } from "@/components/ui";

export default function CarregandoProdutos() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="sk sk-titulo" style={{ height: 28, width: "35%" }} />
      <div className="mt-16">
        <Esqueleto linhas={2} />
      </div>
      <div className="mt-24">
        <span className="sk" style={{ height: 38, width: "100%" }} />
      </div>
      <div className="mt-24">
        <GradeEsqueleto itens={6} />
      </div>
    </main>
  );
}
