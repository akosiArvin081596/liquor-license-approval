"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { onSubmit } from "@/lib/on-submit";
import { checkSetPasswordLinkAction } from "@/server/users/set-password-actions";

const MIN_LENGTH = 12;
type State = { step: "checking" } | { step: "invalid" } | { step: "form"; token: string } | { step: "done" };

const INVALID_TEXT =
  "This link has expired or was already used. Open it again from the message you received, or ask an admin for a new one.";

function takeTokenFromUrl(): string {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
  // Keep the token out of the address bar, history and any later copy of the URL.
  window.history.replaceState(null, "", window.location.pathname);
  return token;
}

export function SetPasswordForm() {
  const [state, setState] = useState<State>({ step: "checking" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A ref survives React's dev-mode double effect, which would otherwise read a stripped URL.
  const tokenRef = useRef<string | null>(null);

  useEffect(() => {
    tokenRef.current ??= takeTokenFromUrl();
    const token = tokenRef.current;
    let live = true;
    void checkSetPasswordLinkAction(token).then(({ valid }) => {
      if (live) setState(valid ? { step: "form", token } : { step: "invalid" });
    });
    return () => {
      live = false;
    };
  }, []);

  async function onSave(form: FormData) {
    if (state.step !== "form") return;
    const password = String(form.get("password") ?? "");
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== String(form.get("confirm") ?? "")) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: password, token: state.token });
    setBusy(false);
    if (!error) {
      setState({ step: "done" });
      return;
    }
    if (error.status === 429) setError("Too many attempts. Wait a minute and try again.");
    else if (error.code === "INVALID_TOKEN") setState({ step: "invalid" });
    else setError("That password can't be used. Try a longer one.");
  }

  const title = state.step === "done" ? "Password set" : state.step === "invalid" ? "Link not valid" : "Set your password";

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {state.step === "checking"
            ? "Checking your link…"
            : state.step === "invalid"
              ? INVALID_TEXT
              : state.step === "done"
                ? "Sign in with your email and new password. You will then set up two-factor."
                : `Choose a password of at least ${MIN_LENGTH} characters. This link works once.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {state.step === "form" ? (
          <form onSubmit={onSubmit(onSave)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={MIN_LENGTH}
                required
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">Repeat the password</Label>
              <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-red-300">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Saving…" : "Set password"}
            </Button>
          </form>
        ) : state.step === "checking" ? null : (
          <Link href="/sign-in" className={buttonVariants({ className: "w-full" })}>
            Go to sign in
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
