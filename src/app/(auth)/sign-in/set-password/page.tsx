import type { Metadata } from "next";

import { SetPasswordForm } from "./set-password-form";

export const metadata: Metadata = { title: "Set your password", referrer: "no-referrer" };

// Public: an invitee has no session yet. The single-use token is in the URL fragment,
// which the browser never sends here; the form reads it and checks it server-side.
export default function SetPasswordPage() {
  return <SetPasswordForm />;
}
