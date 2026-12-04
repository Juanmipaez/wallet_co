import { NextResponse, type NextRequest } from "next/server";

import { createAdminClient } from "@/app/api/cron/_lib/admin-client";
import { isAuthorizedCron } from "@/app/api/cron/_lib/authorize";
import { runEngines } from "@/lib/engines/run";

import { engineDeps } from "./db";

/**
 * The nightly engine job (SPEC §6.5, ADR 0010): posts daily savings interest
 * (§6.2) and credit card installment interest (§6.3) up to each owner's
 * yesterday. Vercel Cron calls it with GET at 05:10
 * UTC (00:10 Bogotá; vercel.json) and the CRON_SECRET bearer token. Catches up
 * and skips what's already posted, so running it again (or by hand) is safe.
 * 502 when an account failed, so the run shows as failed in Vercel.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const results = await runEngines(new Date(), engineDeps(createAdminClient()));

  const failed = results.filter((result) => !result.ok);
  if (failed.length > 0) console.error("Engine job failed for some accounts", failed);
  const posted = results.reduce((total, result) => total + (result.ok ? result.posted : 0), 0);
  // Account ids only: no amounts or user data in the response or logs.
  return NextResponse.json(
    { ok: failed.length === 0, accounts: results.length, posted, failed },
    { status: failed.length === 0 ? 200 : 502 },
  );
}
