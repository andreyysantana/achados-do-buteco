import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  ComponentProps,
  ReactNode,
} from "react";

import { Icone, type NomeIcone } from "./icones";

export function cx(...partes: Array<string | false | null | undefined>): string {
  return partes.filter(Boolean).join(" ");
}

type Variante = "primario" | "secundario" | "fantasma" | "destrutivo";
type Tamanho = "sm" | "md";

export function classesBotao(variante: Variante = "secundario", tamanho: Tamanho = "md", bloco = false) {
  return cx(
    "btn",
    variante === "primario" && "btn-primario",
    variante === "secundario" && "btn-secundario",
    variante === "fantasma" && "btn-fantasma",
    variante === "destrutivo" && "btn-destrutivo",
    tamanho === "sm" && "btn-sm",
    bloco && "btn-bloco",
  );
}

type BotaoProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  tamanho?: Tamanho;
  bloco?: boolean;
  icone?: NomeIcone;
};

export function Botao({
  variante = "secundario",
  tamanho = "md",
  bloco = false,
  icone,
  className,
  children,
  ...props
}: BotaoProps) {
  return (
    <button className={cx(classesBotao(variante, tamanho, bloco), className)} {...props}>
      {icone ? <Icone nome={icone} /> : null}
      {children}
    </button>
  );
}

type BotaoLinkProps = ComponentProps<typeof Link> & {
  variante?: Variante;
  tamanho?: Tamanho;
  bloco?: boolean;
  icone?: NomeIcone;
};

export function BotaoLink({
  variante = "secundario",
  tamanho = "md",
  bloco = false,
  icone,
  className,
  children,
  ...props
}: BotaoLinkProps) {
  return (
    <Link className={cx(classesBotao(variante, tamanho, bloco), className)} {...props}>
      {icone ? <Icone nome={icone} /> : null}
      {children}
    </Link>
  );
}

type BotaoExternoProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  variante?: Variante;
  tamanho?: Tamanho;
  bloco?: boolean;
  icone?: NomeIcone;
};

export function BotaoExterno({
  variante = "primario",
  tamanho = "md",
  bloco = false,
  icone,
  className,
  children,
  ...props
}: BotaoExternoProps) {
  return (
    <a className={cx(classesBotao(variante, tamanho, bloco), className)} {...props}>
      {icone ? <Icone nome={icone} /> : null}
      {children}
    </a>
  );
}

type Tom = "neutra" | "sucesso" | "aviso" | "perigo" | "info" | "marca";

export function Selo({
  tom = "neutra",
  icone,
  children,
  className,
}: {
  tom?: Tom;
  icone?: NomeIcone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "tag",
        tom === "sucesso" && "tag-sucesso",
        tom === "aviso" && "tag-aviso",
        tom === "perigo" && "tag-perigo",
        tom === "info" && "tag-info",
        tom === "marca" && "tag-marca",
        className,
      )}
    >
      {icone ? <Icone nome={icone} size={12} /> : null}
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "article" | "section" | "li";
}) {
  return <Tag className={cx("card", className)}>{children}</Tag>;
}

export function Vazio({
  icone = "caixa",
  titulo,
  children,
  acao,
}: {
  icone?: NomeIcone;
  titulo: string;
  children?: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <div className="vazio" role="status">
      <span className="vazio-icone">
        <Icone nome={icone} size={20} />
      </span>
      <h3>{titulo}</h3>
      {children ? <p className="t-small">{children}</p> : null}
      {acao ? <div className="linha">{acao}</div> : null}
    </div>
  );
}

export function Esqueleto({
  linhas = 3,
  titulo = false,
}: {
  linhas?: number;
  titulo?: boolean;
}) {
  return (
    <div aria-hidden="true">
      {titulo ? <span className="sk sk-titulo" /> : null}
      {Array.from({ length: linhas }).map((_, indice) => (
        <span
          key={indice}
          className="sk sk-linha"
          style={{ width: `${Math.max(40, 100 - indice * 12)}%` }}
        />
      ))}
    </div>
  );
}

export function GradeEsqueleto({ itens = 6 }: { itens?: number }) {
  return (
    <div className="grid-produtos" aria-hidden="true">
      {Array.from({ length: itens }).map((_, indice) => (
        <div key={indice} className="card">
          <span className="sk sk-bloco" />
          <span className="sk sk-titulo mt-16" />
          <Esqueleto linhas={2} />
        </div>
      ))}
    </div>
  );
}

export function Campo({
  id,
  rotulo,
  dica,
  erro,
  obrigatorio,
  children,
  className,
}: {
  id: string;
  rotulo: string;
  dica?: string;
  erro?: string;
  obrigatorio?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("field", className)}>
      <label htmlFor={id}>
        {rotulo}
        {obrigatorio ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children}
      {dica ? (
        <span className="field-dica" id={`${id}-dica`}>
          {dica}
        </span>
      ) : null}
      {erro ? (
        <span className="field-erro" id={`${id}-erro`} role="alert">
          {erro}
        </span>
      ) : null}
    </div>
  );
}

export function Segmentado({
  itens,
}: {
  itens: Array<{ rotulo: string; href: string; atual?: boolean; rotuloAcessivel?: string }>;
}) {
  return (
    <div className="seg" role="group">
      {itens.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="seg-item"
          aria-current={item.atual ? "true" : undefined}
          aria-label={item.rotuloAcessivel}
        >
          {item.rotulo}
        </Link>
      ))}
    </div>
  );
}

export function Tabela({
  legenda,
  children,
  className,
}: {
  legenda?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="tblwrap">
      <table className={cx("tbl", className)}>
        {legenda ? <caption>{legenda}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function EstadoErro({
  titulo = "Não foi possível carregar",
  mensagem,
  acao,
}: {
  titulo?: string;
  mensagem?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="estado-erro" role="alert">
      <span className="vazio-icone" style={{ background: "transparent" }}>
        <Icone nome="alerta" size={20} />
      </span>
      <div className="pilha" style={{ gap: "var(--space-8)", alignItems: "flex-start" }}>
        <h3 className="t-heading">{titulo}</h3>
        <p className="t-small">{mensagem ?? "Tente novamente em instantes."}</p>
        {acao}
      </div>
    </div>
  );
}

export function EstadoAcesso({
  tipo,
  retorno,
  conviteUrl,
}: {
  tipo: "login" | "sem_permissao" | "indisponivel" | "erro";
  retorno?: string;
  conviteUrl?: string | null;
}) {
  if (tipo === "indisponivel") {
    return (
      <EstadoErro
        titulo="Serviço temporariamente indisponível"
        mensagem="Não foi possível falar com o Discord ou com o banco agora. O catálogo público continua disponível."
        acao={
          <BotaoLink href="/produtos" variante="secundario" tamanho="sm">
            Ver catálogo
          </BotaoLink>
        }
      />
    );
  }
  if (tipo === "erro") {
    return (
      <EstadoErro
        mensagem="Algo falhou ao carregar esta área."
        acao={
          <BotaoLink href="/" variante="secundario" tamanho="sm">
            Voltar ao início
          </BotaoLink>
        }
      />
    );
  }
  if (tipo === "sem_permissao") {
    return (
      <Vazio
        icone="usuario"
        titulo="Sua conta não tem acesso a esta área"
        acao={
          <>
            {conviteUrl ? (
              <BotaoExterno href={conviteUrl} target="_blank" rel="noopener" variante="secundario" tamanho="sm" icone="externo">
                Abrir convite do Discord
              </BotaoExterno>
            ) : null}
            <BotaoLink href="/produtos" variante="fantasma" tamanho="sm">
              Continuar vendo o catálogo
            </BotaoLink>
          </>
        }
      >
        Esta área é reservada a membros confirmados (e moderadores) da comunidade.
      </Vazio>
    );
  }
  const destino = retorno ? `/entrar?retorno=${encodeURIComponent(retorno)}` : "/entrar";
  return (
    <Vazio
      icone="usuario"
      titulo="Entre para acessar sua área"
      acao={
        <BotaoLink href={destino} variante="primario" tamanho="sm" icone="controle">
          Entrar com Discord
        </BotaoLink>
      }
    >
      Favoritos, sugestões e avisos ficam vinculados à sua conta confirmada na comunidade.
    </Vazio>
  );
}

function urlPagina(
  base: string,
  pagina: number,
  parametros: Record<string, string | undefined>,
): string {
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) {
    if (valor !== undefined && valor !== "" && chave !== "pagina") busca.set(chave, valor);
  }
  if (pagina > 1) busca.set("pagina", String(pagina));
  const query = busca.toString();
  return query ? `${base}?${query}` : base;
}

export function Paginacao({
  base,
  pagina,
  total,
  porPagina = 24,
  parametros = {},
}: {
  base: string;
  pagina: number;
  total: number;
  porPagina?: number;
  parametros?: Record<string, string | undefined>;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas <= 1) return null;
  return (
    <nav className="paginacao" aria-label="Paginação">
      {pagina > 1 ? (
        <BotaoLink
          href={urlPagina(base, pagina - 1, parametros)}
          variante="secundario"
          tamanho="sm"
          icone="esquerda"
        >
          Anterior
        </BotaoLink>
      ) : (
        <Botao variante="secundario" tamanho="sm" disabled icone="esquerda">
          Anterior
        </Botao>
      )}
      <span className="pagina-atual" aria-current="page">
        Página {pagina} de {paginas}
      </span>
      {pagina < paginas ? (
        <BotaoLink
          href={urlPagina(base, pagina + 1, parametros)}
          variante="secundario"
          tamanho="sm"
        >
          Próxima
          <Icone nome="direita" />
        </BotaoLink>
      ) : (
        <Botao variante="secundario" tamanho="sm" disabled>
          Próxima
          <Icone nome="direita" />
        </Botao>
      )}
    </nav>
  );
}
