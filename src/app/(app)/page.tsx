import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "New approvals" };

// Stub owned by T3 (search portal).
export default async function NewApprovalsPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader
        title="New approvals"
        description="New Texas liquor licenses from the last 30 days, Harris and Montgomery first, distributors first."
      />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">New approvals arrive with T3.</CardContent>
      </Card>
    </>
  );
}
