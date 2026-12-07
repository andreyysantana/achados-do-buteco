import { Icone, type NomeIcone } from "@/components/icones";
import { Card, Selo } from "@/components/ui";

function DicaItem({
  icone,
  titulo,
  children,
}: {
  icone: NomeIcone;
  titulo: string;
  children: string;
}) {
  return (
    <li className="montagem-dica">
      <span className="montagem-dica-icone" aria-hidden="true">
        <Icone nome={icone} size={16} />
      </span>
      <span className="pilha" style={{ gap: 2 }}>
        <span className="t-small" style={{ fontWeight: 600 }}>
          {titulo}
        </span>
        <span className="t-caption muted">{children}</span>
      </span>
    </li>
  );
}

export function MontagemDicas() {
  return (
    <Card as="section" className="montagem-dicas" aria-labelledby="dicas-titulo">
      <div className="linha" style={{ justifyContent: "space-between" }}>
        <h2 id="dicas-titulo" className="t-heading">
          Dicas &amp; configurações
        </h2>
        <Selo tom="info" icone="info">
          Estimativa
        </Selo>
      </div>

      <div className="pilha mt-16" style={{ gap: "var(--space-16)" }}>
        <section aria-labelledby="dicas-compat">
          <h3 id="dicas-compat" className="t-caption muted">
            Compatibilidade
          </h3>
          <ul className="montagem-dicas-lista mt-8">
            <DicaItem icone="check" titulo="Socket da CPU com a placa-mãe">
              Confirme o soquete (ex.: AM5, LGA1700) antes de fechar a build.
            </DicaItem>
            <DicaItem icone="alerta" titulo="Tipo de memória">
              DDR4 e DDR5 não são intercambiáveis. Verifique o padrão da placa.
            </DicaItem>
            <DicaItem icone="caixa" titulo="Fonte e consumo">
              Some o consumo das peças e deixe folga de 20–30% na potência da fonte.
            </DicaItem>
          </ul>
        </section>

        <section aria-labelledby="dicas-memoria">
          <h3 id="dicas-memoria" className="t-caption muted">
            Memória &amp; airflow
          </h3>
          <ul className="montagem-dicas-lista mt-8">
            <DicaItem icone="grafico" titulo="XMP / EXPO">
              Ative o perfil XMP (Intel) ou EXPO (AMD) na BIOS para a frequência cheia.
            </DicaItem>
            <DicaItem icone="controle" titulo="Dual channel">
              Use dois pentes iguais nos slots alternados para o dobro de banda.
            </DicaItem>
            <DicaItem icone="brilho" titulo="Airflow do gabinete">
              Frente e traseira opostas, com mais entrada que saída e poeira sob controle.
            </DicaItem>
          </ul>
        </section>

        <section aria-labelledby="dicas-objetivo">
          <h3 id="dicas-objetivo" className="t-caption muted">
            Por objetivo
          </h3>
          <ul className="montagem-dicas-lista mt-8">
            <DicaItem icone="controle" titulo="Jogos">
              Priorize a placa de vídeo; CPU e 16 GB de RAM equilibram o 1080p/1440p.
            </DicaItem>
            <DicaItem icone="grafico" titulo="Trabalho e criação">
              Mais núcleos de CPU e 32 GB de RAM ajudam render e multitarefa.
            </DicaItem>
            <DicaItem icone="caixa" titulo="Uso do dia a dia">
              SSD rápido e fonte confiável valem mais que potência extra de GPU.
            </DicaItem>
          </ul>
        </section>
      </div>

      <p className="t-caption subtle mt-16">
        Estas dicas são orientações gerais e não substituem a compatibilidade
        oficial dos fabricantes. A verificação automática de gargalo entrará em
        uma fase futura.
      </p>
    </Card>
  );
}
