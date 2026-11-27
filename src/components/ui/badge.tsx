import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide",
  {
    variants: {
      variant: {
        neutral: "border-[#e5dfd3] bg-[#f2efe8] text-[#142130]",
        teal: "border-[#bfe0dd] bg-[#e6f2f1] text-[#134a49]",
        ochre: "border-[#ebd4b0] bg-[#fbf2e3] text-[#8a5415]",
        sage: "border-[#bfe2cd] bg-[#e8f5ed] text-[#1e5c39]",
        crimson: "border-[#ebc2bf] bg-[#fae9e8] text-[#8f2e29]",
        navy: "border-[#142130] bg-[#142130] text-[#faf8f4]",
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
