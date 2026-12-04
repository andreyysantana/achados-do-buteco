import "server-only";
import { falha } from "../contratos";

type CorpoHttp = {
  headers: Pick<Headers, "get">;
  body: { getReader(): Pick<ReadableStreamDefaultReader<Uint8Array>, "read" | "cancel" | "releaseLock"> } | null;
};

export async function lerCorpoLimitado(resposta: CorpoHttp, limite: number) {
  const tamanho = resposta.headers.get("content-length");
  if ((tamanho !== null && Number(tamanho) > limite) || !resposta.body) falha("INDISPONIVEL");
  const reader = resposta.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let texto = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return texto + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limite) falha("INDISPONIVEL");
      texto += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
