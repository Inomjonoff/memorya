import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f6e6c]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#faf8f4] disabled:pointer-events-none disabled:opacity-50 cursor-pointer min-h-11 px-4 py-2.5 active:scale-[0.99]",
  {
    variants: {
      variant: {
        primary:
          "bg-[#142130] text-[#faf8f4] hover:bg-[#1f3145] shadow-xs",
        accent:
          "bg-[#1f6e6c] text-white hover:bg-[#185856] shadow-xs",
        secondary:
          "bg-[#f2efe8] text-[#142130] border border-[#e5dfd3] hover:bg-[#eae5db]",
        outline:
          "bg-white text-[#142130] border border-[#d3cab9] hover:bg-[#f2efe8]/70",
        ghost:
          "bg-transparent text-[#556372] hover:bg-[#f2efe8] hover:text-[#142130]",
        danger:
          "bg-[#b4433d] text-white hover:bg-[#993530] shadow-xs",
        warm:
          "bg-[#fbf2e3] text-[#8a5415] border border-[#ebd4b0] hover:bg-[#f6e6cb]",
      },
      size: {
        default: "min-h-11 px-4 py-2.5 text-sm",
        sm: "min-h-11 px-3.5 py-2 text-xs",
        lg: "min-h-12 px-6 py-3 text-base",
        icon: "h-11 w-11 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
