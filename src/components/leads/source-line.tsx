import { formatTexasDate } from "./format";

export function SourceLine({ asOf }: { asOf: Date }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="source-line">
      <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-400" />
      Source: TABC, as of {formatTexasDate(asOf)}
    </p>
  );
}
