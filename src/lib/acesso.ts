import { erroContrato } from "@/modules/contratos";

export type Exito<T> = { ok: true; data: T };
export type Falha = {
  ok: false;
  status: number;
  code: string;
  tipo: "login" | "sem_permissao" | "indisponivel" | "erro";
  fields?: Record<string, string[]>;
};
export type Resultado<T> = Exito<T> | Falha;

export async function tentar<T>(fn: () => Promise<T>): Promise<Resultado<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    const e = erroContrato(error);
    return {
      ok: false,
      status: e.status,
      code: e.code,
      fields: e.fields,
      tipo:
        e.status === 401
          ? "login"
          : e.status === 403
            ? "sem_permissao"
            : e.status === 503
              ? "indisponivel"
              : "erro",
    };
  }
}
