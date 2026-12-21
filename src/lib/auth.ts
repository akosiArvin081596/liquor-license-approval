import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, twoFactor } from "better-auth/plugins";

import { prisma } from "./db";
import { ac, roles } from "./permissions";

export const APP_NAME = "Liquor License Approval";

export const auth = betterAuth({
  appName: APP_NAME,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Invite-only: accounts are created by an admin (or the seed), never by sign-up.
    disableSignUp: true,
    minPasswordLength: 12,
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
