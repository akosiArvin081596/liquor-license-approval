import type { Metadata } from "next";

import { DeadlinesPanel } from "@/components/deadlines/deadlines-panel";
import { DocumentsPanel } from "@/components/documents/documents-panel";
import { PageHeader } from "@/components/shell/page-header";
import { requirePageUser } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Application" };

// Stub owned by T2. T3 and T4 render here only through their panel slots.
export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser();
  const { id } = await params;
  return (
    <>
      <PageHeader title="Application" description="Timeline, regulator requests and next deadline arrive with T2." />
      <div className="grid gap-6 lg:grid-cols-2">
        <DocumentsPanel applicationId={id} />
        <DeadlinesPanel applicationId={id} />
      </div>
    </>
  );
}
