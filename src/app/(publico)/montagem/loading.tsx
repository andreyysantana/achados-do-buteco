import { Esqueleto } from "@/components/ui";

export default function CarregandoMontagem() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="sk sk-titulo" style={{ height: 28, width: "30%" }} />
      <div className="mt-8">
        <Esqueleto linhas={2} />
      </div>
      <div className="montagem-layout mt-24" aria-hidden="true">
        <div className="montagem-board">
          {Array.from({ length: 6 }).map((_, indice) => (
            <div key={indice} className="card">
              <span className="sk sk-titulo" style={{ width: "40%" }} />
              <span className="sk mt-12" style={{ height: 38, width: "100%" }} />
              <span className="sk sk-bloco mt-12" style={{ height: 52 }} />
            </div>
          ))}
        </div>
        <div className="card">
          <Esqueleto linhas={6} titulo />
        </div>
      </div>
    </main>
  );
}
