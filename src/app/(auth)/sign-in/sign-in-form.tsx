"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { onSubmit } from "@/lib/on-submit";

type Step = "password" | "totp" | "backup";

export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("password");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function done() {
    router.replace(next);
    router.refresh();
  }

  async function onPassword(form: FormData) {
    setBusy(true);
    setError(null);
    const { data, error } = await authClient.signIn.email({
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "Email or password is incorrect.");
      return;
    }
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      setStep("totp");
      return;
    }
    done();
  }

  async function onCode(form: FormData) {
    setBusy(true);
    setError(null);
    const code = String(form.get("code") ?? "").trim();
    const { error } =
      step === "backup"
        ? await authClient.twoFactor.verifyBackupCode({ code })
        : await authClient.twoFactor.verifyTotp({ code });
    setBusy(false);
    if (error) {
      setError(error.status === 429 ? "Too many attempts. Wait a minute and try again." : "That code didn't work. Try the current one.");
      return;
    }
    done();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{step === "password" ? "Sign in" : step === "totp" ? "Two-factor code" : "Backup code"}</CardTitle>
        <CardDescription>
          {step === "password"
            ? "Accounts are by invitation only."
            : step === "totp"
              ? "Enter the 6-digit code from your authenticator app."
              : "Enter one of the backup codes you saved. Each works once."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step === "password" ? (
          <form onSubmit={onSubmit(onPassword)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="username" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        ) : (
          <form key={step} onSubmit={onSubmit(onCode)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="code">Code</Label>
              {step === "totp" ? (
                <Input
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoFocus
                />
              ) : (
                <Input id="code" name="code" autoComplete="off" spellCheck={false} required autoFocus />
              )}
            </div>
            {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Checking…" : "Verify"}
            </Button>
            <Button
              type="button"
              variant="link"
              className="w-full"
              onClick={() => {
                setError(null);
                setStep(step === "totp" ? "backup" : "totp");
              }}
            >
              {step === "totp" ? "Use a backup code instead" : "Use the authenticator app instead"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
