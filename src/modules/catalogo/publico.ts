// Estado de oferta exposto ao público. Estados editoriais internos
// (em revisão, encerrada) são neutralizados para não vazar curadoria/moderarão.
export type EstadoOfertaPublico = "ativa" | "sem_ofertas";

export function estadoOfertaPublico(estados: readonly string[]): EstadoOfertaPublico {
  return estados.includes("ativa") ? "ativa" : "sem_ofertas";
}
