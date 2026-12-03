import { Esqueleto } from "@/components/ui";

export default function CarregandoAdmin() {
  return (
    <main id="conteudo-admin" aria-busy="true">
      <div className="sk sk-titulo" style={{ height: 28, width: "45%" }} />
      <div className="metrics mt-24">
        {Array.from({ length: 5 }).map((_, indice) => (
          <div key={indice} className="kpi">
            <span className="sk sk-linha" style={{ width: "70%" }} />
            <span className="sk sk-titulo" style={{ width: "40%" }} />
          </div>
        ))}
      </div>
      <div className="mt-24">
        <Esqueleto linhas={4} titulo />
      </div>
    </main>
  );
}
