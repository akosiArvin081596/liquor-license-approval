import { ExternalLink } from "lucide-react";

import { DetailSection, type Field } from "./section";
import type { LeadDetailData } from "./types";

type Address = {
  line1: string | null;
  line2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
};

function lines(a: Address): string[] {
  const cityLine = [a.city, [a.state, a.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return [a.line1, a.line2, cityLine].filter((x): x is string => Boolean(x && x.trim()));
}

/**
 * A Google Maps search link built from the premises address only, never the owner's name
 * (no map API or key: https://developers.google.com/maps/documentation/urls/get-started).
 */
export function mapLink(a: Address): string | null {
  const parts = lines(a);
  if (parts.length === 0) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(", "))}`;
}

function AddressValue({ address }: { address: Address }) {
  const parts = lines(address);
  if (parts.length === 0) return <>Not given</>;
  return (
    <>
      {parts.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </>
  );
}

export function WhereSection({ lead }: { lead: LeadDetailData }) {
  const r = lead.record;
  const premises: Address = { line1: r.address, line2: r.address2, city: r.city, state: r.state, zip: r.zip };
  const map = mapLink(premises);
  const fields: Field[] = [
    {
      label: "Premises address",
      value: <AddressValue address={premises} />,
      note: r.county ? `${r.county} County` : undefined,
    },
  ];
  if (lead.kind === "license") {
    const m = lead.record;
    fields.push({
      label: "Mailing address",
      value: (
        <AddressValue
          address={{ line1: m.mailAddress, line2: m.mailAddress2, city: m.mailCity, state: m.mailState, zip: m.mailZip }}
        />
      ),
    });
  }
  return (
    <DetailSection title="Where" fields={fields}>
      {map ? (
        <a
          href={map}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
        >
          Open the premises address in Google Maps
          <ExternalLink aria-hidden className="h-3.5 w-3.5" />
        </a>
      ) : null}
    </DetailSection>
  );
}
