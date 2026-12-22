import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { requirePageRole } from "@/lib/page-guards";
import { listUsers } from "@/server/users/admin-users";

import { UsersAdmin } from "./users-admin";

export const metadata: Metadata = { title: "Users" };

// Admins only; anyone else gets a 404. Every action re-checks the role server-side.
export default async function UsersPage() {
  const me = await requirePageRole("admin");
  const users = await listUsers();
  return (
    <>
      <PageHeader title="Users" description="Invite people, set roles and deactivate accounts." />
      <UsersAdmin
        currentUserId={me.id}
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          twoFactorEnabled: u.twoFactorEnabled,
          active: u.active,
          passwordSet: u.passwordSet,
        }))}
      />
    </>
  );
}
