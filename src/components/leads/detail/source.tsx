import { ExternalLink } from "lucide-react";

import { formatTexasDate } from "../format";

import { CopyButton } from "./copy-button";
import { DetailSection } from "./section";
import type { LeadDetailData } from "./types";

// TABC documents no link that opens one record, so the view links to its Public Inquiry search
// with the number beside it to copy, plus the dataset page (plan § 2; Arvin, Q1, 2026-12-22).
export const TABC_PUBLIC_INQUIRY_URL = "https://apps.tabc.texas.gov/publicinquiry/";

const DATASETS = {
  license: {
    name: "TABC License Information",
    url: "https://data.texas.gov/dataset/TABC-License-Information/7hf9-qc9f",
  },
  application: {
    name: "Pending Original New Primary and Subordinate License Applications",
    url: "https://data.texas.gov/dataset/Pending-Original-New-Primary-and-Subordinate-Licen/mxm5-tdpj",
  },
} as const;

export function OutLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline"
    >
      {children}
      <ExternalLink aria-hidden className="h-3.5 w-3.5" />
    </a>
  );
}

export function SourceSection({ lead }: { lead: LeadDetailData }) {
  const dataset = DATASETS[lead.kind];
  const number = lead.kind === "license" ? lead.record.licenseId : lead.record.applicationId;
  const numberLabel = lead.kind === "license" ? "License number" : "Application number";
  return (
    <DetailSection
      title="Source"
      description="As recorded by TABC. This app only shows these records and never changes them."
      fields={[
        {
          label: "Source",
          value: lead.asOf ? `TABC, as of ${formatTexasDate(lead.asOf)}` : "TABC",
          note: <OutLink href={dataset.url}>{dataset.name} on the Texas Open Data Portal</OutLink>,
        },
        {
          label: numberLabel,
          value: (
            <span className="flex flex-wrap items-center gap-3">
              <span className="font-mono" data-testid="record-number">
                {number}
              </span>
              <CopyButton value={number} label={`Copy the ${numberLabel.toLowerCase()}`} />
            </span>
          ),
        },
        {
          label: "On TABC",
          value: <OutLink href={TABC_PUBLIC_INQUIRY_URL}>Search this number on TABC&apos;s Public Inquiry</OutLink>,
          note: "TABC has no link that opens one record, so paste the number into its search.",
        },
      ]}
    />
  );
}
