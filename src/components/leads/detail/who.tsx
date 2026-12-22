import { DetailSection, orNotGiven } from "./section";
import type { LeadDetailData } from "./types";

export function WhoSection({ lead }: { lead: LeadDetailData }) {
  return (
    <DetailSection
      title="Who"
      description="The names TABC publishes for this record."
      fields={[
        { label: "Trade name (DBA)", value: orNotGiven(lead.record.tradeName) },
        { label: "Owner or legal name", value: orNotGiven(lead.record.owner) },
      ]}
    />
  );
}
