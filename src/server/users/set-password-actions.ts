"use server";

import { prisma } from "@/lib/db";

import { isSetPasswordLinkValid } from "./invites";

/**
 * Public: the set-password page asks this before showing its form. The token arrives in a
 * POST body, never a URL. Used, expired and unknown links give the same answer.
 */
export async function checkSetPasswordLinkAction(token: unknown): Promise<{ valid: boolean }> {
  return { valid: await isSetPasswordLinkValid(prisma, token) };
}
