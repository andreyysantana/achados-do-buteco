import { Esqueleto, GradeEsqueleto } from "@/components/ui";

export default function CarregandoMinhaArea() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="sk sk-titulo" style={{ height: 28, width: "35%" }} />
      <div className="card mt-24">
        <Esqueleto linhas={2} />
      </div>
      <div className="mt-24">
        <GradeEsqueleto itens={3} />
      </div>
    </main>
  );
}
