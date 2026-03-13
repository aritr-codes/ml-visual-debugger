import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export function Select({ label, className = "", children, ...props }: SelectProps) {
  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-medium text-text-secondary mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          className="w-full appearance-none bg-void-800 border border-void-700 text-text-primary rounded-lg px-3 py-2.5 pr-9 text-sm font-sans transition-[border-color,box-shadow] duration-200 focus:border-violet-400 focus:ring-2 focus:ring-violet-500/50 focus:outline-none cursor-pointer"
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          size={14}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
      </div>
    </div>
  );
}
