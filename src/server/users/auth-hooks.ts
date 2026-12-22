import { APIError, getSessionFromCtx, isAPIError } from "better-auth/api";

import { writeAudit } from "../../lib/audit.ts";
import { prisma } from "../../lib/db.ts";

// The logic behind the `hooks` block in src/lib/auth.ts. It must not import auth.ts
// (a cycle); it gets everything it needs from the hook context.

type HookContext = Parameters<typeof getSessionFromCtx>[0];
type HookSession = Awaited<ReturnType<typeof getSessionFromCtx>>;

const TRUST_DEVICE_PATHS = new Set(["/two-factor/verify-totp", "/two-factor/verify-backup-code", "/two-factor/verify-otp"]);

/** Audit action for each admin-plugin write endpoint. */
const ADMIN_WRITES: Record<string, string> = {
  "/admin/create-user": "user.created",
  "/admin/set-role": "user.role_changed",
  "/admin/update-user": "user.updated",
  "/admin/ban-user": "user.deactivated",
  "/admin/unban-user": "user.reactivated",
  "/admin/remove-user": "user.removed",
  "/admin/impersonate-user": "user.impersonation_started",
  "/admin/stop-impersonating": "user.impersonation_stopped",
  "/admin/revoke-user-session": "user.sessions_revoked",
  "/admin/revoke-user-sessions": "user.sessions_revoked",
};

type PendingWrite = { actorId: string | null; targetId: string | null };

// Who acts and on whom is read before the endpoint runs: afterwards the session or
// target may be gone. Keyed by the per-call context object, which both hooks share.
const pendingWrites = new WeakMap<object, PendingWrite>();

function bodyOf(ctx: HookContext): Record<string, unknown> {
  const body: unknown = ctx.body;
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

function forbidden(message: string): never {
  throw new APIError("FORBIDDEN", { message });
}

async function resolveTarget(ctx: HookContext, session: HookSession): Promise<string | null> {
  const body = bodyOf(ctx);
  if (ctx.path === "/admin/stop-impersonating") return session?.user.id ?? null;
  if (ctx.path === "/admin/revoke-user-session") {
    if (typeof body.sessionToken !== "string") return null;
    const row = await prisma.session.findUnique({ where: { token: body.sessionToken }, select: { userId: true } });
    return row?.userId ?? null;
  }
  return typeof body.userId === "string" ? body.userId : null;
}

export async function beforeAuthHook(ctx: HookContext): Promise<void> {
  if (ctx.path === "/two-factor/disable") forbidden("Two-factor is required");
  // A trusted device would skip TOTP for 30 days; it is asked on every sign-in.
  if (TRUST_DEVICE_PATHS.has(ctx.path) && bodyOf(ctx).trustDevice === true) {
    forbidden("Trusted devices are not allowed");
  }
  // Passwords are set only by their owner, from a set-password link (decision 2026-12-22, item 6).
  if (ctx.path === "/admin/set-user-password") forbidden("Passwords are set by their owner");

  if (ctx.path.startsWith("/admin/")) {
    // The admin plugin checks role only; TOTP is required too. Stopping an impersonation
    // runs on the impersonated user's session, who may not have enrolled.
    const session = await getSessionFromCtx(ctx);
    if (ctx.path !== "/admin/stop-impersonating" && session && session.user.twoFactorEnabled !== true) {
      forbidden("Two-factor enrollment required");
    }
    if (ADMIN_WRITES[ctx.path]) {
      const actorId =
        ctx.path === "/admin/stop-impersonating"
          ? ((session?.session.impersonatedBy as string | null | undefined) ?? null)
          : (session?.user.id ?? null);
      pendingWrites.set(ctx.context, { actorId, targetId: await resolveTarget(ctx, session) });
    }
  }
}

function auditData(ctx: HookContext, returned: unknown) {
  const body = bodyOf(ctx);
  if (ctx.path === "/admin/create-user") {
    const role = (returned as { user?: { role?: unknown } } | undefined)?.user?.role;
    return { via: "api", role: typeof role === "string" ? role : null };
  }
  if (ctx.path === "/admin/set-role") return { via: "api", role: body.role as string | string[] };
  if (ctx.path === "/admin/update-user") {
    // Field names only: values can be personal data.
    const data = body.data && typeof body.data === "object" ? Object.keys(body.data).sort() : [];
    return { via: "api", fields: data };
  }
  return { via: "api" };
}

export async function afterAuthHook(ctx: HookContext): Promise<void> {
  const action = ADMIN_WRITES[ctx.path];
  if (!action) return;
  const pending = pendingWrites.get(ctx.context);
  pendingWrites.delete(ctx.context);
  const returned: unknown = (ctx.context as { returned?: unknown }).returned;
  if (returned === undefined || returned instanceof Response || isAPIError(returned)) return;

  const createdId = (returned as { user?: { id?: unknown } }).user?.id;
  const targetId = ctx.path === "/admin/create-user" && typeof createdId === "string" ? createdId : pending?.targetId;
  if (!targetId) throw new APIError("INTERNAL_SERVER_ERROR", { message: "Audit target not found" });

  await writeAudit(prisma, {
    actorId: pending?.actorId ?? null,
    action,
    entityType: "user",
    entityId: targetId,
    data: auditData(ctx, returned),
  });
}
