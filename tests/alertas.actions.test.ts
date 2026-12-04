import { expect, it, vi } from "vitest";
import { falha } from "@/modules/contratos";
import { cancelarAlertaPreco, criarAlertaPreco, editarAlertaPreco, listarAlertasPreco, marcarAlertaPrecoLido } from "@/modules/membros/actions";

const mock = vi.hoisted(() => ({ origem: vi.fn(), membro: vi.fn(), tx: vi.fn() }));
vi.mock("@/modules/identidade", () => ({ validarOrigemMutacao: mock.origem, exigirMembro: mock.membro }));
vi.mock("@/db", () => ({ db: { transaction: mock.tx } }));

it("exige origem e sessão inclusive para listar e limita por membro", async () => {
  const id = crypto.randomUUID();
  const acoes = [() => criarAlertaPreco({ varianteId: id, alvoCentavos: 100 }), () => editarAlertaPreco({ alertaId: id, alvoCentavos: 100 }),
    () => cancelarAlertaPreco({ alertaId: id }), () => marcarAlertaPrecoLido({ alertaId: id }), () => listarAlertasPreco()];
  mock.origem.mockImplementation(() => falha("SEM_PERMISSAO"));
  for (const acao of acoes) expect(await acao()).toMatchObject({ error: { status: 403 } });
  expect(mock.membro).not.toHaveBeenCalled();
  mock.origem.mockResolvedValue(undefined);
  mock.membro.mockImplementation(() => falha("LOGIN_NECESSARIO"));
  for (const acao of acoes) expect(await acao()).toMatchObject({ error: { status: 401 } });
  expect(mock.tx).not.toHaveBeenCalled();

  mock.membro.mockResolvedValue({ id });
  mock.tx.mockResolvedValue({ id });
  for (let i = 0; i < 15; i++) expect(await acoes[i % 4]()).toMatchObject({ ok: true });
  expect(await acoes[0]()).toMatchObject({ error: { status: 429 } });
  expect(await listarAlertasPreco()).toMatchObject({ ok: true });
});
