import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LeadDetail } from "@/components/leads/detail/lead-detail";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page-guards";
import { getSourceAsOf } from "@/server/leads/as-of";
import { backHref, getPendingApplication } from "@/server/leads/detail";
import type { RawSearchParams } from "@/server/leads/search-params";

// A generic title: the owner's name stays out of the browser history and tab list.
export const metadata: Metadata = { title: "Pending application" };

export default async function ApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  await requirePageUser();
  const { id } = await params;
  const record = await getPendingApplication(prisma, id);
  if (!record) notFound();
  const [asOf, { back }] = await Promise.all([getSourceAsOf(prisma, "tabc_pending"), searchParams]);
  return (
    <LeadDetail lead={{ kind: "application", record, asOf, now: new Date() }} back={backHref(back, "/pending")} />
  );
}
