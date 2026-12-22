import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";

import { APP_NAME } from "./app.ts";
import { prisma } from "./db.ts";
import { ac, roles } from "./permissions.ts";
import { afterAuthHook, beforeAuthHook } from "../server/users/auth-hooks.ts";

export { APP_NAME };

export const auth = betterAuth({
  appName: APP_NAME,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Invite-only: accounts are created by an admin (or the seed), never by sign-up.
    disableSignUp: true,
    minPasswordLength: 12,
    // A set-password link signs the user out everywhere, including sessions started after it was issued.
    revokeSessionsOnPasswordReset: true,
  },
  // Single-use link tokens are stored as SHA-256 hashes, so a database reader can't use one.
  verification: { storeIdentifier: "hashed" },
  hooks: {
    // TOTP is required for everyone and asked on every sign-in: nobody may switch it
    // off (an admin resets it instead) or trust a device, and a session without it may
    // not reach admin endpoints. Every successful admin-plugin write is audit-logged.
    // The rules and their tests live in src/server/users/auth-hooks.ts.
    before: createAuthMiddleware(async (ctx) => {
      await beforeAuthHook(ctx);
    }),
    after: createAuthMiddleware(async (ctx) => {
      await afterAuthHook(ctx);
    }),
  },
  plugins: [
    twoFactor({ issuer: APP_NAME }),
    // Least privilege for any user created without an explicit role.
    admin({ ac, roles, defaultRole: "staff", adminRoles: ["admin"] }),
    // Must stay last so it can set cookies from Server Actions.
    nextCookies(),
  ],
  advanced: {
    // Staging nginx overwrites X-Forwarded-For with the client address. Walking the
    // chain from the right past loopback also keeps a forged leading entry, or a
    // proxy that appends, from moving the client into another rate-limit bucket.
    ipAddress: {
      trustedProxies: ["127.0.0.1", "::1"],
    },
  },
});

export type Session = typeof auth.$Infer.Session;
