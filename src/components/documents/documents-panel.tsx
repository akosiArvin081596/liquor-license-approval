import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Panel slot owned by T3 (documents). The detail page renders it; T3 fills it in
// without touching the page. It must check access itself before loading data.
export function DocumentsPanel({ applicationId }: { applicationId: string }) {
  return (
    <Card data-slot="documents-panel" data-application-id={applicationId}>
      <CardHeader>
        <CardTitle>Documents</CardTitle>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">Documents arrive with T3.</CardContent>
    </Card>
  );
}
