import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";

import { APP_NAME } from "./app.ts";
import { prisma } from "./db.ts";
import { ac, roles } from "./permissions.ts";

export { APP_NAME };

export const auth = betterAuth({
  appName: APP_NAME,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Invite-only: accounts are created by an admin (or the seed), never by sign-up.
    disableSignUp: true,
    minPasswordLength: 12,
  },
  hooks: {
    // The admin plugin checks role only. TOTP is required for everyone, so a
    // session whose user has not enrolled may not reach admin endpoints, and
    // nobody may switch two-factor off (an admin resets it instead).
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/two-factor/disable") {
        throw new APIError("FORBIDDEN", { message: "Two-factor is required" });
      }
      if (ctx.path.startsWith("/admin/")) {
        const session = await getSessionFromCtx(ctx);
        if (session && session.user.twoFactorEnabled !== true) {
          throw new APIError("FORBIDDEN", { message: "Two-factor enrollment required" });
        }
      }
    }),
  },
  plugins: [
    twoFactor({ issuer: APP_NAME }),
    // Least privilege for any user created without an explicit role.
    admin({ ac, roles, defaultRole: "counsel", adminRoles: ["admin"] }),
    // Must stay last so it can set cookies from Server Actions.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
