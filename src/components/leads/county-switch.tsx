import Link from "next/link";

import { cn } from "@/lib/cn";

/** The New approvals scope: the two focus counties, or statewide. */
export function CountySwitch({ statewide }: { statewide: boolean }) {
  const options = [
    { label: "Harris and Montgomery", href: "/", active: !statewide },
    { label: "Statewide", href: "/?county=statewide", active: statewide },
  ];
  return (
    <nav aria-label="County scope" className="mb-6 inline-flex rounded-xl border border-border p-1">
      {options.map((option) => (
        <Link
          key={option.label}
          href={option.href}
          aria-current={option.active ? "page" : undefined}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground",
            option.active && "bg-primary/15 text-foreground",
          )}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
