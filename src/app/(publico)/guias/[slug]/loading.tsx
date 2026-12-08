import { Esqueleto } from "@/components/ui";

export default function CarregandoGuia() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="sk sk-linha" style={{ width: "40%", maxWidth: 360 }} />
      <div className="guia-layout mt-24" aria-hidden="true">
        <article>
          <div className="sk sk-titulo" style={{ height: 32, width: "75%" }} />
          <div className="mt-16">
            <Esqueleto linhas={2} />
          </div>
          <div className="mt-24">
            <Esqueleto linhas={6} />
          </div>
        </article>
        <aside className="card">
          <Esqueleto linhas={3} titulo />
        </aside>
      </div>
    </main>
  );
}
