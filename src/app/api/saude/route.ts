import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  let status = 200;

  try {
    const { obterPoolSaude } = await import("@/db");
    await obterPoolSaude().query("select offers.version, guides.featured, price_observations.source_record_id, stores.price_policy from offers, guides, price_observations, stores limit 0");
  } catch {
    status = 503;
  }

  return NextResponse.json(
    { status: status === 200 ? "ok" : "indisponivel" },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
