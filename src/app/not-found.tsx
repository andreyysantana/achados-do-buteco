import Link from "next/link";

import { BotaoLink, Vazio } from "@/components/ui";

export default function NaoEncontrado() {
  return (
    <main id="conteudo" className="container pagina">
      <Vazio
        icone="busca"
        titulo="Página não encontrada"
        acao={
          <>
            <BotaoLink href="/produtos" variante="primario" tamanho="sm">
              Ver produtos
            </BotaoLink>
            <BotaoLink href="/" variante="secundario" tamanho="sm">
              Voltar ao início
            </BotaoLink>
          </>
        }
      >
        O endereço pode ter mudado ou o item não está publicado. Se você chegou de
        um link de guia, o produto pode ter sido despublicado.
      </Vazio>
      <p className="t-caption subtle mt-16" style={{ textAlign: "center" }}>
        Procure no{" "}
        <Link href="/produtos" className="link">
          catálogo
        </Link>{" "}
        ou veja os{" "}
        <Link href="/guias" className="link">
          guias
        </Link>
        .
      </p>
    </main>
  );
}
