import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageRole } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Users" };

// Stub owned by T1 (accounts). Admins only; anyone else gets a 404.
export default async function UsersPage() {
  await requirePageRole("admin");
  return (
    <>
      <PageHeader title="Users" description="Invite people, set roles and deactivate accounts." />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">User management arrives with T1.</CardContent>
      </Card>
    </>
  );
}
