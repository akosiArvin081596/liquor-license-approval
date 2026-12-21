import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary/15 text-violet-200",
        secondary: "border-white/10 bg-white/[0.04] text-muted-foreground",
        outline: "border-border text-foreground",
        violet: "border-violet-500/25 bg-violet-500/10 text-violet-300",
        cyan: "border-cyan-400/25 bg-cyan-400/10 text-cyan-300",
        amber: "border-amber-500/25 bg-amber-400/10 text-amber-300",
        success: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
        destructive: "border-destructive/30 bg-destructive/15 text-red-300",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
