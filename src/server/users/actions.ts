"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";

import { AuthzError, requireRole } from "@/lib/authz";
import { roleSchema } from "@/lib/domain";

import {
  UserActionError,
  changeRole,
  deactivateUser,
  inviteUser,
  issueNewLink,
  reactivateUser,
  resetTwoFactor,
} from "./admin-users";
import { inviteSchema, userIdSchema } from "./schemas";

// Server Actions for /admin/users. Each one checks for an enrolled, active admin first;
// a refusal returns a message and no data.

export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

async function asAdmin<T extends object>(run: (actor: { id: string }) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const actor = await requireRole("admin");
    const result = await run({ id: actor.id });
    revalidatePath("/admin/users");
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof AuthzError) return { ok: false, error: "You are not allowed to do that." };
    if (error instanceof UserActionError) return { ok: false, error: error.message };
    if (error instanceof ZodError) return { ok: false, error: error.issues[0]?.message ?? "Check the form." };
    throw error;
  }
}

export async function inviteUserAction(input: unknown) {
  return asAdmin(async (actor) => {
    const { link } = await inviteUser(actor, inviteSchema.parse(input));
    return { link };
  });
}

export async function issueNewLinkAction(userId: unknown) {
  return asAdmin((actor) => issueNewLink(actor, userIdSchema.parse(userId)));
}

export async function changeRoleAction(userId: unknown, role: unknown) {
  return asAdmin(async (actor) => {
    await changeRole(actor, userIdSchema.parse(userId), roleSchema.parse(role));
    return {};
  });
}

export async function deactivateUserAction(userId: unknown) {
  return asAdmin(async (actor) => {
    await deactivateUser(actor, userIdSchema.parse(userId));
    return {};
  });
}

export async function reactivateUserAction(userId: unknown) {
  return asAdmin(async (actor) => {
    await reactivateUser(actor, userIdSchema.parse(userId));
    return {};
  });
}

export async function resetTwoFactorAction(userId: unknown) {
  return asAdmin(async (actor) => {
    await resetTwoFactor(actor, userIdSchema.parse(userId));
    return {};
  });
}
