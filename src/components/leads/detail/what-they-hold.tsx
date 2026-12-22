import { LEAD_CATEGORY_LABELS } from "@/lib/domain";

import { licenseTypeLabel } from "../license-type-labels";

import { DetailSection, orNotGiven, type Field } from "./section";
import type { LeadDetailData } from "./types";

function typeValue(code: string) {
  const label = licenseTypeLabel(code);
  return (
    <>
      <span className="font-mono text-xs font-semibold">{code}</span>
      {label ? <span className="ml-2">{label}</span> : null}
    </>
  );
}

export function WhatTheyHoldSection({ lead }: { lead: LeadDetailData }) {
  const { record } = lead;
  const fields: Field[] = [
    { label: lead.kind === "license" ? "License type" : "Applied for", value: typeValue(record.licenseType) },
    { label: "Category", value: LEAD_CATEGORY_LABELS[record.category] },
  ];
  if (lead.kind === "license") {
    fields.push(
      { label: "Tier", value: orNotGiven(lead.record.tier) },
      { label: "Subordinate permits", value: orNotGiven(lead.record.subordinates) },
      { label: "Food and Beverage Certificate", value: lead.record.foodAndBeverage ? "Yes" : "No" },
    );
  } else {
    fields.push(
      { label: "Primary license number", value: orNotGiven(lead.record.primaryLicenseId) },
      { label: "Subordinate license number", value: orNotGiven(lead.record.subordinateLicenseId) },
    );
  }
  return <DetailSection title="What they hold" fields={fields} />;
}
