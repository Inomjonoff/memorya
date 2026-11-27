import { cn } from "@/lib/utils";

interface MemoryaLogoProps {
  compact?: boolean;
  className?: string;
}

export function MemoryaLogo({ compact = false, className }: MemoryaLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Outer folio frame */}
        <rect
          x="2"
          y="2"
          width="32"
          height="32"
          rx="8"
          fill="#142130"
        />
        {/* Left folio page */}
        <path
          d="M9 11.5C9 10.6716 9.67157 10 10.5 10H16.5C17.3284 10 18 10.6716 18 11.5V25.5C18 24.6716 17.3284 24 16.5 24H10.5C9.67157 24 9 24.6716 9 25.5V11.5Z"
          stroke="#FAF8F4"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Right folio page */}
        <path
          d="M27 11.5C27 10.6716 26.3284 10 25.5 10H19.5C18.6716 10 18 10.6716 18 11.5V25.5C18 24.6716 18.6716 24 19.5 24H25.5C26.3284 24 27 24.6716 27 25.5V11.5Z"
          stroke="#FAF8F4"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Ascending memory spark / bookmark apex */}
        <path
          d="M12.5 18L16 14.5L19.5 17L23.5 12.5"
          stroke="#5AB5AF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23.5" cy="12.5" r="1.7" fill="#E09B4B" />
      </svg>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span className="font-serif text-[19px] font-semibold tracking-[0.04em] text-[#142130]">
            MEMORYA
          </span>
          <span className="mt-0.5 text-[10px] font-medium tracking-[0.12em] uppercase text-[#5A6775]">
            Learn · Remember · Evolve
          </span>
        </div>
      )}
    </div>
  );
}
