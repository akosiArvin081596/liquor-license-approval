import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Applications" };

// Stub owned by T2 (tracker).
export default async function ApplicationsPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Applications" description="Filings with TTB, Washington LCB and Oregon OLCC." />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">The tracker board arrives with T2.</CardContent>
      </Card>
    </>
  );
}
