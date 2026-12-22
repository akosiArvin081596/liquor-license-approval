import { prisma } from "@/lib/db";
import { getOfficialFacts, type OfficialFacts } from "@/server/leads/official-facts";

import { formatCalendarDate, formatTexasDate } from "../format";

import { DetailSection, orNotGiven, type Field } from "./section";
import { OutLink } from "./source";
import type { LeadDetailData } from "./types";

// Texas Comptroller facts (docs/plans/C1a-official-facts.md). It loads its own data, so the pages
// and LeadDetailData don't change. Every amount arrives formatted from the server.

const TITLE = "Official business facts";
const DESCRIPTION = "Source: Texas Comptroller. Codes are shown as the Comptroller publishes them.";
const RECEIPTS_URL = "https://data.texas.gov/d/naix-2893";
const FRANCHISE_URL = "https://data.texas.gov/d/9cir-efmm";

const month = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

function asOf(label: string, date: Date | null): string {
  return date ? `${label}, as of ${formatTexasDate(date)}` : label;
}

function NoRecord({ note }: { note?: string }) {
  return (
    <DetailSection
      title={TITLE}
      description={DESCRIPTION}
      fields={[{ label: "Public record", value: "No public record found.", note }]}
    />
  );
}

function factsFields(facts: OfficialFacts): Field[] {
  const r = facts.receipt;
  const lines = [
    ["Liquor", r.liquor],
    ["Wine", r.wine],
    ["Beer", r.beer],
    ["Cover charge", r.coverCharge],
  ].filter(([, value]) => value !== null);
  const fields: Field[] = [
    {
      label: "Mixed-beverage receipts",
      value: `${orNotGiven(r.total)} in ${month.format(r.obligationMonth)}`,
      note: lines.length > 0 ? lines.map(([name, value]) => `${name} ${value}`).join(" · ") : undefined,
    },
  ];
  const e = facts.entity;
  if (e) {
    fields.push(
      { label: "Entity type", value: orNotGiven(e.organizationType), note: "Comptroller code" },
      { label: "SOS file number", value: orNotGiven(e.sosFileNumber) },
      { label: "SOS charter date", value: formatCalendarDate(e.sosCharterDate) },
      {
        label: "SOS status",
        value: orNotGiven(e.sosStatusCode),
        note: e.sosStatusDate ? `Comptroller code, since ${formatCalendarDate(e.sosStatusDate)}` : "Comptroller code",
      },
      { label: "NAICS code", value: orNotGiven(e.naicsCode) },
    );
  } else {
    fields.push({ label: "Entity", value: "No active franchise-tax record found for the filer." });
  }
  fields.push({
    label: "Source",
    value: asOf("Texas Comptroller", facts.receiptsAsOf),
    note: (
      <span className="flex flex-col gap-1">
        <OutLink href={RECEIPTS_URL}>Mixed Beverage Gross Receipts</OutLink>
        {e ? <OutLink href={FRANCHISE_URL}>{asOf("Active Franchise Taxpayers", facts.entityAsOf)}</OutLink> : null}
      </span>
    ),
  });
  return fields;
}

export async function OfficialFactsSection({ lead }: { lead: LeadDetailData }) {
  if (lead.kind !== "license") return <NoRecord note="Pending applications have no permit yet." />;
  const facts = await getOfficialFacts(prisma, lead.record);
  if (!facts) return <NoRecord note="Only mixed-beverage permits that have filed a monthly return appear here." />;
  return <DetailSection title={TITLE} description={DESCRIPTION} fields={factsFields(facts)} />;
}
