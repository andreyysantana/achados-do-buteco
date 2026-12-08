import Link from "next/link";

import { Icone } from "./icones";
import { Selo } from "./ui";
import { data, dataCurta, dataHora, moeda, rotuloCondicao } from "@/lib/formato";

export type PontoHistorico = {
  observadoEm: string;
  centavos: number;
  freteCentavos: number | null;
};

export type DadosHistorico = {
  estado: "sem_dados" | "desatualizado" | "unico" | "serie";
  pontos: PontoHistorico[];
  menorCentavos: number | null;
  ultimaVerificacao: string | null;
  lacunas: Array<{ inicio: string; fim: string }>;
  moeda: string;
  condicao: string | null;
  periodo: number;
};

const L = 56;
const R = 16;
const T = 16;
const B = 30;
const W = 720;
const H = 220;

function desenhar(pontos: PontoHistorico[], lacunas: DadosHistorico["lacunas"]) {
  const tempos = pontos.map((p) => new Date(p.observadoEm).getTime());
  const valores = pontos.map((p) => p.centavos);
  const inicio = Math.min(...tempos);
  const fim = Math.max(...tempos);
  const minValor = Math.min(...valores);
  const maxValor = Math.max(...valores);
  const faixa = Math.max(maxValor - minValor, Math.max(1, Math.round(minValor * 0.05)));
  const piso = Math.max(0, minValor - faixa);
  const teto = maxValor + faixa;
  const largura = W - L - R;
  const altura = H - T - B;
  const spanTempo = Math.max(fim - inicio, 1);

  const x = (tempo: number) =>
    pontos.length === 1 ? L + largura / 2 : L + ((tempo - inicio) / spanTempo) * largura;
  const y = (valor: number) =>
    T + altura - ((valor - piso) / Math.max(teto - piso, 1)) * altura;

  const coords = pontos.map((ponto) => ({
    ponto,
    x: x(new Date(ponto.observadoEm).getTime()),
    y: y(ponto.centavos),
  }));

  const porIntervalo = new Set(lacunas.map((l) => `${l.inicio}|${l.fim}`));
  const segmentos = [] as Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    tracejado: boolean;
  }>;
  for (let indice = 1; indice < coords.length; indice += 1) {
    const anterior = coords[indice - 1];
    const atual = coords[indice];
    segmentos.push({
      x1: anterior.x,
      y1: anterior.y,
      x2: atual.x,
      y2: atual.y,
      tracejado: porIntervalo.has(
        `${anterior.ponto.observadoEm}|${atual.ponto.observadoEm}`,
      ),
    });
  }

  const linhasGrade = Array.from({ length: 4 }, (_, indice) => {
    const fracao = indice / 3;
    const valor = piso + (teto - piso) * (1 - fracao);
    return { y: T + altura * fracao, valor: Math.round(valor) };
  });

  return {
    coords,
    segmentos,
    linhasGrade,
    largura,
    altura,
    piso,
    teto,
    y,
    x,
  };
}

export function HistoricoPreco({
  historico,
  links,
}: {
  historico: DadosHistorico;
  links: { 30: string; 90: string };
}) {
  const { estado, pontos, menorCentavos, ultimaVerificacao, condicao } = historico;
  const resumo =
    pontos.length === 0
      ? "Sem histórico de preço registrado nesta janela."
      : (() => {
          const valores = pontos.map((p) => p.centavos);
          const minimo = Math.min(...valores);
          const maximo = Math.max(...valores);
          const primeiro = pontos[0];
          const ultimo = pontos.at(-1)!;
          return `Preço variou entre ${moeda(minimo)} e ${moeda(maximo)} entre ${dataCurta(primeiro.observadoEm)} e ${dataCurta(ultimo.observadoEm)}; menor preço ${moeda(menorCentavos)}.`;
        })();

  return (
    <section className="card historico-card" aria-labelledby="titulo-historico">
      <div className="historico-cabecalho">
        <div>
          <h2 id="titulo-historico" className="t-title">
            Histórico de preço
          </h2>
          <p className="t-caption subtle mt-8">
            Condição: {rotuloCondicao(condicao)} · moeda {historico.moeda}
          </p>
        </div>
        <div className="seg" role="group" aria-label="Período do histórico">
          <Link
            href={links[30]}
            className="seg-item"
            aria-current={historico.periodo === 30 ? "true" : undefined}
          >
            30 dias
          </Link>
          <Link
            href={links[90]}
            className="seg-item"
            aria-current={historico.periodo === 90 ? "true" : undefined}
          >
            90 dias
          </Link>
        </div>
      </div>

      {estado === "sem_dados" ? (
        <div className="vazio" role="status">
          <span className="vazio-icone">
            <Icone nome="grafico" size={20} />
          </span>
          <h3>Sem histórico ainda</h3>
          <p className="t-small">
            Confira o preço atual na loja. A série aparece quando houver
            observações autorizadas nesta janela.
          </p>
        </div>
      ) : (
        <>
          {estado === "desatualizado" ? (
            <div className="estado-aviso mt-8" role="status">
              <Icone nome="relogio" size={18} />
              <p className="t-small">
                Última verificação em {data(ultimaVerificacao)} — acima do prazo da
                fonte. O valor abaixo não é uma afirmação de preço atual.
              </p>
            </div>
          ) : null}

          <div className="historico-metricas mt-16">
            <div className="metric">
              <span className="rotulo">Menor preço no período</span>
              <span className="val">{moeda(menorCentavos)}</span>
            </div>
            <div className="metric">
              <span className="rotulo">Última verificação</span>
              <span className="val" style={{ fontSize: 16, lineHeight: "24px" }}>
                {data(ultimaVerificacao)}
              </span>
            </div>
            <div className="metric">
              <span className="rotulo">Observações</span>
              <span className="val" style={{ fontSize: 16, lineHeight: "24px" }}>
                {pontos.length}
              </span>
            </div>
          </div>

          {pontos.length === 1 ? (
            <div className="card mt-16" style={{ background: "var(--bg-inset)" }}>
              <div className="linha">
                <Selo tom="info" icone="info">
                  Registro único
                </Selo>
                <span className="t-small muted">
                  único valor observado em{" "}
                  <time dateTime={pontos[0].observadoEm}>
                    {dataHora(pontos[0].observadoEm)}
                  </time>
                </span>
              </div>
              <p className="preco-heroi mt-8">{moeda(pontos[0].centavos)}</p>
              <p className="t-caption subtle">
                Frete{" "}
                {pontos[0].freteCentavos === null
                  ? "não informado"
                  : moeda(pontos[0].freteCentavos)}
                . Ainda não há curva para desenhar.
              </p>
            </div>
          ) : (
            <figure className="mt-16" style={{ margin: 0 }}>
              <div className="grafico-poco">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  role="img"
                  aria-label={resumo}
                  preserveAspectRatio="xMidYMid meet"
                >
                  {(() => {
                    const g = desenhar(pontos, historico.lacunas);
                    return (
                      <>
                        {g.linhasGrade.map((linha) => (
                          <g key={linha.y}>
                            <line
                              x1={L}
                              y1={linha.y}
                              x2={W - R}
                              y2={linha.y}
                              stroke="var(--chart-grid)"
                              strokeWidth={1}
                            />
                            <text
                              x={L - 8}
                              y={linha.y + 3}
                              textAnchor="end"
                              className="eixo-texto"
                              fill="var(--chart-axis)"
                            >
                              {moeda(linha.valor)}
                            </text>
                          </g>
                        ))}
                        {g.segmentos.map((segmento, indice) => (
                          <line
                            key={indice}
                            x1={segmento.x1}
                            y1={segmento.y1}
                            x2={segmento.x2}
                            y2={segmento.y2}
                            stroke="var(--chart-highlight)"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeDasharray={segmento.tracejado ? "4 5" : undefined}
                          />
                        ))}
                        {g.coords.map((c) => (
                          <circle
                            key={c.ponto.observadoEm}
                            cx={c.x}
                            cy={c.y}
                            r={3}
                            fill="var(--chart-highlight)"
                          />
                        ))}
                        <text
                          x={L}
                          y={H - 8}
                          textAnchor="start"
                          className="eixo-texto"
                          fill="var(--chart-axis)"
                        >
                          {dataCurta(pontos[0].observadoEm)}
                        </text>
                        <text
                          x={W - R}
                          y={H - 8}
                          textAnchor="end"
                          className="eixo-texto"
                          fill="var(--chart-axis)"
                        >
                          {dataCurta(pontos.at(-1)!.observadoEm)}
                        </text>
                      </>
                    );
                  })()}
                </svg>
              </div>
              {historico.lacunas.length ? (
                <figcaption className="t-caption subtle mt-8">
                  Trechos tracejados indicam intervalos sem observação acima da
                  frequência da fonte (lacunas de coleta).
                </figcaption>
              ) : null}
            </figure>
          )}

          <p className="resumo-serie mt-16">{resumo}</p>

          <details className="tabela-dados">
            <summary className="btn btn-secundario btn-sm" style={{ display: "inline-flex" }}>
              Ver dados
            </summary>
            <div className="mt-8">
              <div className="tblwrap">
                <table className="tbl">
                  <caption>
                    Observações de preço desta oferta e variante, condição{" "}
                    {rotuloCondicao(condicao)}.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Data</th>
                      <th scope="col" className="num">
                        Preço
                      </th>
                      <th scope="col" className="num">
                        Frete
                      </th>
                      <th scope="col">Condição</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pontos.map((ponto) => (
                      <tr key={ponto.observadoEm}>
                        <td>
                          <time dateTime={ponto.observadoEm}>
                            {dataHora(ponto.observadoEm)}
                          </time>
                        </td>
                        <td className="num mono">{moeda(ponto.centavos)}</td>
                        <td className="num mono">
                          {ponto.freteCentavos === null
                            ? "-"
                            : moeda(ponto.freteCentavos)}
                        </td>
                        <td>{rotuloCondicao(condicao)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
