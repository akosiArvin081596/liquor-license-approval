import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getAuthState } from "@/lib/authz";
import { safeNext } from "@/lib/safe-next";
import { getSession } from "@/lib/session";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const target = safeNext(typeof next === "string" ? next : null);
  const state = getAuthState(await getSession());
  if (state === "ok") redirect(target);
  if (state === "needs_2fa") redirect("/two-factor/setup");
  return <SignInForm next={target} />;
}
