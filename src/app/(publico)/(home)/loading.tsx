import { Esqueleto, GradeEsqueleto } from "@/components/ui";

export default function CarregandoHome() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="hero" style={{ gap: "var(--space-12)" }}>
        <span className="sk sk-linha" style={{ width: 180 }} />
        <span className="sk" style={{ height: 40, width: "60%", maxWidth: 560 }} />
        <span className="sk sk-linha" style={{ width: "50%", maxWidth: 480 }} />
        <span className="sk" style={{ height: 46, width: "min(560px, 100%)" }} />
      </div>
      <div className="mt-24">
        <Esqueleto linhas={1} titulo />
        <div className="guia-destaque mt-16">
          <div className="card guia-destaque-principal">
            <Esqueleto linhas={3} titulo />
          </div>
          <div className="pilha">
            <span className="sk sk-bloco" style={{ height: 68 }} />
            <span className="sk sk-bloco" style={{ height: 68 }} />
          </div>
        </div>
      </div>
      <div className="mt-32">
        <Esqueleto linhas={1} titulo />
        <div className="mt-16">
          <GradeEsqueleto itens={6} />
        </div>
      </div>
    </main>
  );
}
