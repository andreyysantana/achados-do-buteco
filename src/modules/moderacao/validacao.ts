import { z } from "zod";
import { ErroContrato, inteiroPositivo, uuid } from "../contratos";

export const identidadeEdicao = { id: uuid.optional(), versao: inteiroPositivo.optional() };
export const estadoEditorial = z.enum(["rascunho", "publicado"]);
export const estadoEditorialBanco = { rascunho: "draft", publicado: "published" } as const;
export const editorialPublico = { draft: "rascunho", published: "publicado", archived: "arquivado" } as const;

export function conferirIdentidade({ id, versao }: { id?: string; versao?: number }) {
  if (id && versao === undefined) throw new ErroContrato("ENTRADA_INVALIDA", { versao: ["Informe a versão esperada para editar."] });
  if (!id && versao !== undefined) throw new ErroContrato("ENTRADA_INVALIDA", { versao: ["Versão só se aplica a uma edição."] });
}
