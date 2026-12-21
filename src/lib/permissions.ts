import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

// Better Auth access control for the admin plugin. `user`/`session` statements
// gate the admin endpoints (only `admin` holds them); `application` is ours.
export const statements = {
  ...defaultStatements,
  application: ["read", "write"],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  admin: ac.newRole({ ...adminAc.statements, application: ["read", "write"] }),
  staff: ac.newRole({ application: ["read", "write"] }),
  counsel: ac.newRole({ application: ["read"] }),
};
