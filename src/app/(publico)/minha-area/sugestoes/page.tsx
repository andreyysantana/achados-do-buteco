import Link from "next/link";

import { Icone } from "@/components/icones";
import { SugestaoForm } from "@/components/sugestao-form";
import {
  BotaoLink,
  Card,
  EstadoAcesso,
  EstadoErro,
  Paginacao,
  Selo,
  Vazio,
} from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { data } from "@/lib/formato";
import { urlHttps } from "@/modules/contratos";
import { listarSugestoes } from "@/modules/membros";

type Params = Promise<Record<string, string | string[] | undefined>>;

function primeiro(valor: string | string[] | undefined): string {
  if (Array.isArray(valor)) return valor[0] ?? "";
  return valor ?? "";
}

const tomEstado = {
  pendente: "aviso",
  aprovada: "sucesso",
  rejeitada: "perigo",
} as const;

export const metadata = { title: "Sugestões" };

export default async function SugestoesPage({ searchParams }: { searchParams: Params }) {
  const bruto = await searchParams;
  const pagina = primeiro(bruto.pagina) || "1";
  const resultado = await tentar(() => listarSugestoes({ pagina }));
  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;

  return (
    <main id="conteudo" className="container pagina">
      <nav className="breadcrumb" aria-label="Você está aqui">
        <Link href="/minha-area">Minha área</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Sugestões</span>
      </nav>
      <h1 className="t-display">Sugestões</h1>

      <nav className="tabs mt-24" aria-label="Seções da minha área">
        <Link href="/minha-area" className="tab">
          Visão geral
        </Link>
        <Link href="/minha-area/favoritos" className="tab">
          Favoritos
        </Link>
        <Link href="/minha-area/sugestoes" className="tab" aria-current="page">
          Sugestões
        </Link>
        <Link href="/minha-area/alertas" className="tab">
          Alertas
        </Link>
      </nav>

      {!resultado.ok ? (
        resultado.tipo === "erro" ? (
          <EstadoErro
            acao={
              <BotaoLink href="/minha-area/sugestoes" variante="secundario" tamanho="sm">
                Tentar de novo
              </BotaoLink>
            }
          />
        ) : (
          <EstadoAcesso
            tipo={resultado.tipo}
            retorno="/minha-area/sugestoes"
            conviteUrl={conviteUrl}
          />
        )
      ) : (
        <div className="cols">
          <SugestaoForm />

          <section aria-labelledby="titulo-sugestoes">
            <h2 id="titulo-sugestoes" className="t-heading">
              Suas sugestões
            </h2>
            {resultado.data.itens.length ? (
              <ul className="pilha sr-lista mt-16">
                {resultado.data.itens.map((item) => (
                  <li key={item.id}>
                    <Card>
                      <div className="linha" style={{ justifyContent: "space-between" }}>
                        <Selo tom={tomEstado[item.estado]} icone="info">
                          {item.estado === "pendente"
                            ? "Em análise"
                            : item.estado === "aprovada"
                              ? "Aprovada"
                              : "Recusada"}
                        </Selo>
                        <span className="t-caption subtle">
                          <time dateTime={item.criadoEm ?? undefined}>
                            {data(item.criadoEm)}
                          </time>
                        </span>
                      </div>
                      <p className="t-small mt-8">{item.descricao}</p>
                      {item.url ? (
                        <p className="t-caption subtle mt-8">
                          <Icone nome="link" size={12} /> {item.url}
                        </p>
                      ) : null}
                      {item.motivo ? (
                        <p className="t-caption muted mt-8">
                          Motivo da decisão: {item.motivo}
                        </p>
                      ) : null}
                    </Card>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-16">
                <Vazio icone="mais" titulo="Nenhuma sugestão enviada">
                  Use o formulário ao lado para indicar um produto à curadoria.
                </Vazio>
              </div>
            )}
            <Paginacao
              base="/minha-area/sugestoes"
              pagina={resultado.data.pagina}
              total={resultado.data.total}
            />
          </section>
        </div>
      )}
    </main>
  );
}
