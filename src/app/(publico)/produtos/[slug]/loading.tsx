import { Esqueleto } from "@/components/ui";

export default function CarregandoProduto() {
  return (
    <main id="conteudo" className="container pagina" aria-busy="true">
      <div className="sk sk-linha" style={{ width: "45%", maxWidth: 420 }} />
      <div className="sk sk-titulo mt-16" style={{ height: 32, width: "70%" }} />
      <div className="produto-grid mt-24" aria-hidden="true">
        <div className="sk sk-bloco" style={{ aspectRatio: "4 / 3" }} />
        <div className="card">
          <Esqueleto linhas={5} titulo />
        </div>
        <div className="card">
          <Esqueleto linhas={4} titulo />
        </div>
      </div>
    </main>
  );
}
