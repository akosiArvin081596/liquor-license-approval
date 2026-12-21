import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Deadlines" };

// Stub owned by T4 (deadlines).
export default async function DeadlinesPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Deadlines" description="Regulator responses, renewals and filing dates." />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">Deadlines arrive with T4.</CardContent>
      </Card>
    </>
  );
}
