import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Pending applications" };

// Stub owned by T3 (search portal).
export default async function PendingPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader
        title="Pending applications"
        description="New license applications TABC has received or is reviewing."
      />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">Pending applications arrive with T3.</CardContent>
      </Card>
    </>
  );
}
