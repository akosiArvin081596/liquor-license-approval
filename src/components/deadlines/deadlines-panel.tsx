import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Panel slot owned by T4 (deadlines). The detail page renders it; T4 fills it in
// without touching the page. It must check access itself before loading data.
export function DeadlinesPanel({ applicationId }: { applicationId: string }) {
  return (
    <Card data-slot="deadlines-panel" data-application-id={applicationId}>
      <CardHeader>
        <CardTitle>Deadlines</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">Deadlines arrive with T4.</CardContent>
    </Card>
  );
}
