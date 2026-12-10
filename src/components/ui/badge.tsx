import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide",
  {
    variants: {
      variant: {
        neutral: "border-slate-200 bg-slate-100 text-slate-700",
        teal: "border-indigo-200 bg-indigo-50 text-indigo-700",
        ochre: "border-amber-200 bg-amber-50 text-amber-800",
        sage: "border-emerald-200 bg-emerald-50 text-emerald-700",
        crimson: "border-rose-200 bg-rose-50 text-rose-700",
        navy: "border-slate-900 bg-slate-900 text-white",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function CefrBadge({ level }: { level: string }) {
  const variant =
    level === "A1" || level === "A2"
      ? "sage"
      : level === "B1" || level === "B2"
        ? "teal"
        : "ochre";
  return (
    <Badge variant={variant} className="font-mono font-semibold">
      {level}
    </Badge>
  );
}
