"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { onSubmit } from "@/lib/on-submit";

type Enrollment = { totpURI: string; secret: string; backupCodes: string[] };

function secretOf(uri: string): string {
  return new URL(uri).searchParams.get("secret") ?? "";
}

export function SetupForm() {
  const router = useRouter();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPassword(form: FormData) {
    setBusy(true);
    setError(null);
    const { data, error } = await authClient.twoFactor.enable({
      password: String(form.get("password") ?? ""),
      method: "totp",
    });
    setBusy(false);
    if (error || !data || data.method !== "totp") {
      setError("That password is incorrect.");
      return;
    }
    setEnrollment({ totpURI: data.totpURI, secret: secretOf(data.totpURI), backupCodes: data.backupCodes });
  }

  async function onCode(form: FormData) {
    setBusy(true);
    setError(null);
    const { error } = await authClient.twoFactor.verifyTotp({ code: String(form.get("code") ?? "").trim() });
    setBusy(false);
    if (error) {
      setError("That code didn't work. Check the time on your phone and try the current code.");
      return;
    }
    router.replace("/");
    router.refresh();
  }

  async function onSignOut() {
    await authClient.signOut();
    router.replace("/sign-in");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Set up two-factor</CardTitle>
        <CardDescription>
          Two-factor sign-in is required. Use an authenticator app such as 1Password, Google
          Authenticator or Authy.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!enrollment ? (
          <form onSubmit={onSubmit(onPassword)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Confirm your password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Starting…" : "Continue"}
            </Button>
          </form>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Add this setup key to your authenticator app, or{" "}
                <a className="text-primary underline-offset-4 hover:underline" href={enrollment.totpURI}>
                  open it in the app
                </a>{" "}
                on this device.
              </p>
              <code
                data-testid="totp-secret"
                className="block break-all rounded-lg border border-border bg-white/[0.03] p-3 font-mono text-sm tracking-wider"
              >
                {enrollment.secret}
              </code>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                Backup codes. Each works once if you lose your phone. Store them somewhere safe now;
                they are not shown again.
              </p>
              <ul className="grid grid-cols-2 gap-1 font-mono text-sm">
                {enrollment.backupCodes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
            <form onSubmit={onSubmit(onCode)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="code">6-digit code from the app</Label>
                <Input
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                />
              </div>
              {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Checking…" : "Turn on two-factor"}
              </Button>
            </form>
          </>
        )}
        <Button type="button" variant="ghost" className="w-full" onClick={onSignOut}>
          Sign out
        </Button>
      </CardContent>
    </Card>
  );
}
