"use client";

import { useRouter } from "next/navigation";

import { Icone } from "@/components/icones";
import { Selo } from "@/components/ui";
import { moeda, rotuloCondicao } from "@/lib/formato";
import type { ChaveSlot, SelecaoMontagem, SlotResolvido } from "@/modules/montagem";
import { urlSaidaOferta } from "@/modules/montagem/ofertas";

const seloRotulo = {
  menor_preco: { texto: "Menor preço", tom: "sucesso" as const, icone: "estrela" as const },
  encerrada: { texto: "Oferta encerrada", tom: "perigo" as const, icone: "relogio" as const },
};

function SeletorSlot({
  slot,
  valor,
  onEscolher,
}: {
  slot: SlotResolvido;
  valor: string;
  onEscolher: (chave: ChaveSlot, valor: string) => void;
}) {
  const escolhido = slot.escolhido;
  const oferta = escolhido?.melhorOferta ?? null;
  const preco = oferta?.precoAtualCentavos ?? null;
  const selo = escolhido?.selo ? seloRotulo[escolhido.selo] : null;
  const id = `slot-${slot.chave}`;
  const semOpcoes = slot.opcoes.length === 0;

  return (
    <article className="montagem-slot card">
      <div className="montagem-slot-topo">
        <h2 className="t-heading">{slot.rotulo}</h2>
        {escolhido ? (
          <Selo tom="sucesso" icone="check">
            Escolhido
          </Selo>
        ) : (
          <Selo tom={semOpcoes ? "neutra" : "marca"}>
            {semOpcoes ? "Sem peças" : "Escolher"}
          </Selo>
        )}
      </div>

      <label htmlFor={id} className="sr-only">
        Escolher {slot.rotulo}
      </label>
      <select
        id={id}
        className="select"
        value={valor}
        onChange={(evento) => onEscolher(slot.chave, evento.target.value)}
        disabled={semOpcoes}
        aria-describedby={`${id}-estado`}
      >
        <option value="">
          {semOpcoes ? "Nenhuma peça cadastrada" : "Escolha uma peça"}
        </option>
        {slot.opcoes.map((opcao) => {
          const precoOpcao = opcao.melhorOferta?.precoAtualCentavos ?? null;
          return (
            <option key={opcao.id} value={opcao.id}>
              {opcao.titulo}
              {precoOpcao !== null ? ` — ${moeda(precoOpcao)}` : ""}
            </option>
          );
        })}
      </select>

      <p className="sr-only" id={`${id}-estado`} aria-live="polite">
        {escolhido
          ? `${slot.rotulo}: ${escolhido.titulo}${preco !== null ? `, ${moeda(preco)}` : ", sem oferta ativa"}`
          : `${slot.rotulo}: nenhuma peça escolhida`}
      </p>

      {escolhido ? (
        <div className="montagem-slot-escolhido">
          <span className="montagem-slot-imagem">
            {escolhido.imagemUrl ? (
              // Mantemos <img> nativo: a URL vem de anúncios de lojas/CDNs
              // arbitrários (ex.: Mercado Livre), que não cabem em remotePatterns
              // estáveis. É o mesmo padrão de CartaoProduto/CartaoProdutoDetalhe e
              // fica coberto pela CSP img-src 'self' data: https:.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={escolhido.imagemUrl} alt="" loading="lazy" />
            ) : (
              <Icone nome="caixa" size={22} />
            )}
          </span>
          <div className="montagem-slot-info">
            <span className="titulo">{escolhido.titulo}</span>
            {preco !== null ? (
              <span className="linha">
                <span className="montagem-slot-preco">{moeda(preco)}</span>
                {oferta?.condicao ? (
                  <span className="t-caption subtle">
                    {rotuloCondicao(oferta.condicao)}
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="t-caption subtle">
                {escolhido.estadoOferta === "em_revisao"
                  ? "Oferta em revisão"
                  : "Sem oferta ativa no momento"}
              </span>
            )}
            <span className="linha">
              {oferta?.loja ? (
                <span className="t-caption subtle">em {oferta.loja.nome}</span>
              ) : null}
              {selo ? (
                <Selo tom={selo.tom} icone={selo.icone}>
                  {selo.texto}
                </Selo>
              ) : null}
            </span>
          </div>
        </div>
      ) : (
        <p className="t-caption subtle montagem-vazio">
          {semOpcoes
            ? "Ainda não há produtos publicados nesta categoria."
            : "Escolha uma peça para ver preço, loja e oferta."}
        </p>
      )}

      {urlSaidaOferta(escolhido) ? (
        <a
          className="btn btn-secundario btn-sm montagem-ver-oferta"
          href={urlSaidaOferta(escolhido)!}
          target="_blank"
          rel="nofollow sponsored noopener"
          aria-label={`Ver oferta de ${escolhido?.titulo ?? slot.rotulo} em nova aba`}
        >
          <Icone nome="externo" size={14} />
          Ver oferta
        </a>
      ) : null}
    </article>
  );
}

export function MontagemBoard({
  slots,
  selecao,
}: {
  slots: SlotResolvido[];
  selecao: SelecaoMontagem;
}) {
  const router = useRouter();

  function escolher(chave: ChaveSlot, valor: string) {
    const params = new URLSearchParams(window.location.search);
    if (valor) params.set(chave, valor);
    else params.delete(chave);
    const query = params.toString();
    router.replace(query ? `/montagem?${query}` : "/montagem", { scroll: false });
  }

  return (
    <div className="montagem-board" role="group" aria-label="Peças do computador">
      {slots.map((slot) => (
        <SeletorSlot
          key={slot.chave}
          slot={slot}
          valor={selecao[slot.chave] ?? ""}
          onEscolher={escolher}
        />
      ))}
    </div>
  );
}
