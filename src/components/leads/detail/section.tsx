import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type Field = { label: string; value: React.ReactNode; note?: React.ReactNode };

/** One detail section: a titled card holding a label and value list. */
export function DetailSection({
  title,
  description,
  fields,
  children,
}: {
  title: string;
  description?: string;
  fields: Field[];
  children?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-white/[0.06]">
          {fields.map((field) => (
            <div key={field.label} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
              <dt className="text-sm text-muted-foreground">{field.label}</dt>
              <dd className="text-sm text-foreground">
                {field.value}
                {field.note ? <div className="text-xs text-muted-foreground">{field.note}</div> : null}
              </dd>
            </div>
          ))}
        </dl>
        {children}
      </CardContent>
    </Card>
  );
}

export function orNotGiven(value: string | null | undefined): string {
  return value && value.trim() !== "" ? value : "Not given";
}
