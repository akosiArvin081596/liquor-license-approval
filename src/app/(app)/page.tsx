import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Overview" };

// Stub owned by T5 (overview).
export default async function OverviewPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Overview" description="Where every filing stands, by agency and status." />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">Overview arrives with T5.</CardContent>
      </Card>
    </>
  );
}
