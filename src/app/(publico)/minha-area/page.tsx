import Link from "next/link";

import { Icone } from "@/components/icones";
import { Sair } from "@/components/sair";
import { BotaoLink, EstadoAcesso, Selo } from "@/components/ui";
import { tentar } from "@/lib/acesso";
import { iniciais, plural } from "@/lib/formato";
import { urlHttps } from "@/modules/contratos";
import { exigirAcesso } from "@/modules/identidade";
import { minhaArea } from "@/modules/membros";

export const metadata = { title: "Minha área" };

export default async function MinhaAreaPage() {
  const resultado = await tentar(() => minhaArea());
  const convite = urlHttps.safeParse(process.env.DISCORD_INVITE_URL);
  const conviteUrl = convite.success ? convite.data : null;

  if (!resultado.ok) {
    return (
      <main id="conteudo" className="container pagina">
        <h1 className="t-display">Minha área</h1>
        <div className="mt-24">
          <EstadoAcesso
            tipo={resultado.tipo}
            retorno="/minha-area"
            conviteUrl={conviteUrl}
          />
        </div>
      </main>
    );
  }

  const { usuario, favoritos, sugestoes, avisos } = resultado.data;
  const moderacao = await tentar(() => exigirAcesso("A"));
  const podeModerar = moderacao.ok;

  return (
    <main id="conteudo" className="container pagina">
      <h1 className="t-display">Minha área</h1>
      <p className="t-small muted mt-8">
        Sua conta, favoritos e sugestões vinculados à comunidade.
      </p>

      <div className="conta-card mt-24">
        <span className="avatar" aria-hidden="true">
          {iniciais(usuario.nome)}
        </span>
        <div className="pilha" style={{ gap: 4 }}>
          <span className="t-heading">{usuario.nome}</span>
          <span className="linha">
            <Selo tom="sucesso" icone="check">
              Vínculo confirmado
            </Selo>
            <span className="t-caption subtle">membro do Buteco dos Devs</span>
          </span>
        </div>
        <Sair
          className="btn btn-secundario btn-sm"
          style={{ marginLeft: "auto" }}
          icone
        />
        {podeModerar ? (
          <BotaoLink
            href="/admin"
            variante="secundario"
            tamanho="sm"
            icone="controle"
          >
            Moderação
          </BotaoLink>
        ) : null}
      </div>

      <nav className="tabs mt-24" aria-label="Seções da minha área">
        <Link href="/minha-area" className="tab" aria-current="page">
          Visão geral
        </Link>
        <Link href="/minha-area/favoritos" className="tab">
          Favoritos
        </Link>
        <Link href="/minha-area/sugestoes" className="tab">
          Sugestões
        </Link>
        <Link href="/minha-area/alertas" className="tab">
          Alertas
        </Link>
      </nav>

      <div className="metrics" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <Link href="/minha-area/favoritos" className="kpi">
          <span className="t-caption muted">
            <Icone nome="coracao" size={12} /> Favoritos
          </span>
          <span className="num">{favoritos}</span>
          <span className="t-caption subtle">
            {plural(favoritos, "produto salvo", "produtos salvos")}
          </span>
        </Link>
        <Link href="/minha-area/sugestoes" className="kpi">
          <span className="t-caption muted">
            <Icone nome="mais" size={12} /> Sugestões
          </span>
          <span className="num">{sugestoes}</span>
          <span className="t-caption subtle">
            {plural(sugestoes, "sugestão enviada", "sugestões enviadas")}
          </span>
        </Link>
        <div className="kpi">
          <span className="t-caption muted">
            <Icone nome="alerta" size={12} /> Avisos de oferta
          </span>
          <span className="num">{avisos}</span>
          <span className="t-caption subtle">
            {plural(avisos, "aviso enviado", "avisos enviados")}
          </span>
        </div>
        <Link href="/minha-area/alertas" className="kpi">
          <span className="t-caption muted">
            <Icone nome="relogio" size={12} /> Alertas de preço
          </span>
          <span className="num">
            <Icone nome="relogio" size={20} />
          </span>
          <span className="t-caption subtle">avisos in-app</span>
        </Link>
      </div>
    </main>
  );
}
