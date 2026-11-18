"use server";

import { redirect } from "next/navigation";

import { LOGIN_PATH } from "@/lib/auth/routes";
import { createClient } from "@/lib/db/server";

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  // "local" ends only this device's session.
  await supabase.auth.signOut({ scope: "local" });
  redirect(LOGIN_PATH);
}
