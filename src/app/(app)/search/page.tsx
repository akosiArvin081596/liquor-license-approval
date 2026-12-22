import type { Metadata } from "next";

import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Search" };

// Stub owned by T3 (search portal). T3 builds the detail view inside search/**.
export default async function SearchPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Search" description="Search licenses by county, ZIP, city, type and name." />
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">Search arrives with T3.</CardContent>
      </Card>
    </>
  );
}
