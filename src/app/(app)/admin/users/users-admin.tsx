"use client";

import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLES } from "@/lib/domain";
import { onSubmit } from "@/lib/on-submit";
import {
  changeRoleAction,
  deactivateUserAction,
  inviteUserAction,
  issueNewLinkAction,
  reactivateUserAction,
  resetTwoFactorAction,
  type ActionResult,
} from "@/server/users/actions";

export type AdminUserRow = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  twoFactorEnabled: boolean;
  active: boolean;
  passwordSet: boolean;
};

type Shown = { kind: "invite" } | { kind: "manage"; user: AdminUserRow } | { kind: "link"; name: string; link: string } | null;

function RoleBadge({ role }: { role: string | null }) {
  return <Badge variant={role === "admin" ? "violet" : "secondary"}>{role ?? "none"}</Badge>;
}

function StatusBadge({ user }: { user: AdminUserRow }) {
  if (!user.active) return <Badge variant="destructive">Deactivated</Badge>;
  if (!user.passwordSet) return <Badge variant="amber">Invited</Badge>;
  return <Badge variant="success">Active</Badge>;
}

export function UsersAdmin({ users, currentUserId }: { users: AdminUserRow[]; currentUserId: string }) {
  const [shown, setShown] = useState<Shown>(null);
  const close = () => setShown(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setShown({ kind: "invite" })}>Invite user</Button>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead className="hidden sm:table-cell">Role</TableHead>
                <TableHead className="hidden md:table-cell">2FA</TableHead>
                <TableHead className="hidden sm:table-cell">Status</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="font-medium">{user.name}</div>
                    <div className="text-xs text-muted-foreground [overflow-wrap:anywhere] md:hidden">{user.email}</div>
                    {/* Small screens: role and status sit under the name instead of in columns. */}
                    <div className="mt-1.5 flex flex-wrap gap-1.5 sm:hidden">
                      <RoleBadge role={user.role} />
                      <StatusBadge user={user} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden [overflow-wrap:anywhere] md:table-cell">{user.email}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <RoleBadge role={user.role} />
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Badge variant={user.twoFactorEnabled ? "cyan" : "secondary"}>
                      {user.twoFactorEnabled ? "On" : "Off"}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <StatusBadge user={user} />
                  </TableCell>
                  <TableCell className="text-right">
                    {user.id === currentUserId ? (
                      <span className="text-xs text-muted-foreground">You</span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Manage ${user.name}`}
                        onClick={() => setShown({ kind: "manage", user })}
                      >
                        Manage
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={shown?.kind === "invite"} onOpenChange={(open) => !open && close()}>
        {shown?.kind === "invite" ? (
          <InviteDialog onLink={(name, link) => setShown({ kind: "link", name, link })} />
        ) : null}
      </Dialog>
      <Dialog open={shown?.kind === "manage"} onOpenChange={(open) => !open && close()}>
        {shown?.kind === "manage" ? (
          <ManageDialog
            key={shown.user.id}
            user={shown.user}
            onDone={close}
            onLink={(link) => setShown({ kind: "link", name: shown.user.name, link })}
          />
        ) : null}
      </Dialog>
      <Dialog open={shown?.kind === "link"} onOpenChange={(open) => !open && close()}>
        {shown?.kind === "link" ? <LinkDialog name={shown.name} link={shown.link} /> : null}
      </Dialog>
    </>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-red-300">
      {error}
    </p>
  ) : null;
}

function InviteDialog({ onLink }: { onLink: (name: string, link: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(form: FormData) {
    return new Promise<void>((resolve) =>
      startTransition(async () => {
        setError(null);
        const name = String(form.get("name") ?? "");
        const result = await inviteUserAction({ name, email: String(form.get("email") ?? ""), role: form.get("role") });
        if (result.ok) onLink(name, result.link);
        else setError(result.error);
        resolve();
      }),
    );
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Invite user</DialogTitle>
        <DialogDescription>
          You get a single-use link to send them yourself. They set their own password, then turn on two-factor.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit(submit)} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="invite-name">Name</Label>
          <Input id="invite-name" name="name" autoComplete="off" required maxLength={100} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-email">Email</Label>
          <Input id="invite-email" name="email" type="email" autoComplete="off" required maxLength={254} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-role">Role</Label>
          <Select id="invite-role" name="role" defaultValue="staff">
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </Select>
        </div>
        <ErrorLine error={error} />
        <DialogFooter>
          <Button type="submit" disabled={pending}>
            {pending ? "Creating…" : "Create invite link"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

type Confirm = "link" | "reset" | "deactivate" | null;

const CONFIRM_TEXT: Record<Exclude<Confirm, null>, { title: string; body: string; button: string }> = {
  link: {
    title: "New set-password link",
    body: "Their earlier links stop working and they are signed out everywhere. They choose a new password from the link.",
    button: "Create new link",
  },
  reset: {
    title: "Reset two-factor",
    body: "They are signed out and must set up two-factor again at their next sign-in. Do this only when they ask (for example, a lost phone).",
    button: "Reset two-factor",
  },
  deactivate: {
    title: "Deactivate",
    body: "They are signed out at once and can't sign in until an admin reactivates them. Their links stop working.",
    button: "Deactivate",
  },
};

function ManageDialog({
  user,
  onDone,
  onLink,
}: {
  user: AdminUserRow;
  onDone: () => void;
  onLink: (link: string) => void;
}) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run<T extends object>(action: () => Promise<ActionResult<T>>, after?: (result: T) => void) {
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) setError(result.error);
      else if (after) after(result);
      else onDone();
    });
  }

  function onRole(form: FormData) {
    run(() => changeRoleAction(user.id, form.get("role")));
    return Promise.resolve();
  }

  if (confirm) {
    const text = CONFIRM_TEXT[confirm];
    return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {text.title}: {user.name}
          </DialogTitle>
          <DialogDescription>{text.body}</DialogDescription>
        </DialogHeader>
        <ErrorLine error={error} />
        <DialogFooter>
          <Button variant="ghost" onClick={() => setConfirm(null)} disabled={pending}>
            Back
          </Button>
          <Button
            variant={confirm === "link" ? "default" : "destructive"}
            disabled={pending}
            onClick={() => {
              if (confirm === "link") {
                run(
                  () => issueNewLinkAction(user.id),
                  (result) => onLink(result.link),
                );
              } else {
                run(() => (confirm === "reset" ? resetTwoFactorAction(user.id) : deactivateUserAction(user.id)));
              }
            }}
          >
            {text.button}
          </Button>
        </DialogFooter>
      </DialogContent>
    );
  }

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Manage {user.name}</DialogTitle>
        <DialogDescription className="break-all">{user.email}</DialogDescription>
      </DialogHeader>
      <form onSubmit={onSubmit(onRole)} className="flex items-end gap-2">
        <div className="flex-1 space-y-2">
          <Label htmlFor="manage-role">Role</Label>
          <Select id="manage-role" name="role" defaultValue={user.role ?? "staff"}>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          Save role
        </Button>
      </form>
      <ErrorLine error={error} />
      <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:flex-wrap">
        {user.active ? (
          <>
            <Button variant="outline" onClick={() => setConfirm("link")} disabled={pending}>
              New set-password link
            </Button>
            <Button variant="outline" onClick={() => setConfirm("reset")} disabled={pending}>
              Reset two-factor
            </Button>
            <Button variant="destructive" onClick={() => setConfirm("deactivate")} disabled={pending}>
              Deactivate
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => run(() => reactivateUserAction(user.id))} disabled={pending}>
            Reactivate
          </Button>
        )}
      </div>
    </DialogContent>
  );
}

function LinkDialog({ name, link }: { name: string; link: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Set-password link for {name}</DialogTitle>
        <DialogDescription>
          The app sends no email. Send this link to {name} yourself. It works once and expires in 24 hours. It is shown
          only now; if it is lost, create a new one.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-2">
        <Label htmlFor="set-password-link">Link</Label>
        <Input id="set-password-link" readOnly value={link} onFocus={(event) => event.currentTarget.select()} />
      </div>
      <DialogFooter>
        <Button
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
