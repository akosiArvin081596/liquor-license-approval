import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LeadDetail } from "@/components/leads/detail/lead-detail";
import { prisma } from "@/lib/db";
import { requirePageUser } from "@/lib/page-guards";
import { getSourceAsOf } from "@/server/leads/as-of";
import { backHref, getLicense } from "@/server/leads/detail";
import type { RawSearchParams } from "@/server/leads/search-params";

// A generic title: the owner's name stays out of the browser history and tab list.
export const metadata: Metadata = { title: "License" };

export default async function LicenseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  await requirePageUser();
  const { id } = await params;
  const record = await getLicense(prisma, id);
  if (!record) notFound();
  const [asOf, { back }] = await Promise.all([getSourceAsOf(prisma, "tabc_licenses"), searchParams]);
  return <LeadDetail lead={{ kind: "license", record, asOf, now: new Date() }} back={backHref(back, "/search")} />;
}
