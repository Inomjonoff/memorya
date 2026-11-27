import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => {
  return (
    <input
      type={type}
      className={cn(
        "flex min-h-11 w-full rounded-xl border border-[#d3cab9] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#142130] placeholder:text-[#7c8794] transition-colors focus-visible:outline-none focus-visible:border-[#1f6e6c] focus-visible:ring-2 focus-visible:ring-[#1f6e6c]/20 disabled:cursor-not-allowed disabled:bg-[#f2efe8] disabled:opacity-70",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-24 w-full rounded-xl border border-[#d3cab9] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#142130] placeholder:text-[#7c8794] transition-colors focus-visible:outline-none focus-visible:border-[#1f6e6c] focus-visible:ring-2 focus-visible:ring-[#1f6e6c]/20 disabled:cursor-not-allowed disabled:bg-[#f2efe8] disabled:opacity-70",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => {
  return (
    <select
      className={cn(
        "flex min-h-11 w-full rounded-xl border border-[#d3cab9] bg-white px-3.5 py-2.5 text-base sm:text-sm text-[#142130] transition-colors focus-visible:outline-none focus-visible:border-[#1f6e6c] focus-visible:ring-2 focus-visible:ring-[#1f6e6c]/20 disabled:cursor-not-allowed disabled:bg-[#f2efe8]",
        className,
      )}
      ref={ref}
      {...props}
    >
      {children}
    </select>
  );
});
Select.displayName = "Select";
