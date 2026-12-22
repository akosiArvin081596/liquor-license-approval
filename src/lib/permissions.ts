import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";

// Better Auth access control for the admin plugin. `user`/`session` statements
// gate the admin endpoints (only `admin` holds them); `lead` is ours. Users only
// read and export leads; the import is the only writer.
export const statements = {
  ...defaultStatements,
  lead: ["read", "export"],
} as const;

export const ac = createAccessControl(statements);

export const roles = {
  admin: ac.newRole({ ...adminAc.statements, lead: ["read", "export"] }),
  staff: ac.newRole({ lead: ["read", "export"] }),
};
