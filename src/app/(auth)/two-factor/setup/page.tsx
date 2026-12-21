import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getAuthState } from "@/lib/authz";
import { getSession } from "@/lib/session";

import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up two-factor" };

// Two-factor is required for everyone; a signed-in user without it lands here.
export default async function TwoFactorSetupPage() {
  const state = getAuthState(await getSession());
  if (state === "anonymous") redirect("/sign-in");
  if (state === "ok") redirect("/");
  return <SetupForm />;
}
