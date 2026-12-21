import { APP_NAME } from "@/lib/app";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <p className="text-gradient text-lg font-semibold tracking-tight">{APP_NAME}</p>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
