import { cn } from "@/lib/utils";

interface MemoryaLogoProps {
  compact?: boolean;
  className?: string;
}

export function MemoryaLogo({ compact = false, className }: MemoryaLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-xs"
      >
        <defs>
          <linearGradient id="memoryaLogoGrad" x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="55%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="32" height="32" rx="10" fill="url(#memoryaLogoGrad)" />
        <path
          d="M10.5 24.5V12.5L18 19.5L25.5 12.5V24.5"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="11.25" r="1.8" fill="#5EEAD4" />
      </svg>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-sans text-[18px] font-bold tracking-tight text-slate-900">
            MEMORYA
          </span>
          <span className="mt-0.5 text-[10px] font-medium tracking-[0.14em] uppercase text-slate-500">
            Learn · Remember · Evolve
          </span>
        </div>
      )}
    </div>
  );
}
