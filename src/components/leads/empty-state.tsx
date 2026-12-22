import { Card, CardContent } from "@/components/ui/card";

export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-6">
        <h2 className="font-medium text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{children}</p>
      </CardContent>
    </Card>
  );
}

export function NoImportYet() {
  return (
    <EmptyState title="No TABC import yet">
      Records appear here after the first daily import from TABC&apos;s public data.
    </EmptyState>
  );
}
