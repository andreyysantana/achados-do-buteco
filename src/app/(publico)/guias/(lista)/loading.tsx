import { Esqueleto } from "@/components/ui";

export default function CarregandoGuias() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="sk sk-titulo" style={{ height: 28, width: "25%" }} />
      <div className="mt-16">
        <Esqueleto linhas={2} />
      </div>
      <div className="lista-guias mt-24" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, indice) => (
          <div key={indice} className="card">
            <Esqueleto linhas={3} titulo />
          </div>
        ))}
      </div>
    </main>
  );
}
