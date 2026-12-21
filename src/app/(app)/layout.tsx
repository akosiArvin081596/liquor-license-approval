import { AppNav } from "@/components/shell/app-nav";
import { APP_NAME } from "@/lib/app";
import { requirePageUser } from "@/lib/page-guards";

// Every route in (app) needs a signed-in user with TOTP and a valid role.
// Pages still guard themselves: a layout does not re-run on client navigation.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  return (
    <>
      <AppNav appName={APP_NAME} userName={user.name ?? ""} role={user.role} />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </>
  );
}
