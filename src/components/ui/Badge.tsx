import type { ReactNode } from "react";

type BadgeVariant = "violet" | "green" | "blue" | "pink" | "amber" | "red";

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  violet: "bg-violet-500/10 text-violet-400",
  green: "bg-emerald-500/10 text-emerald-400",
  blue: "bg-sky-500/10 text-sky-400",
  pink: "bg-pink-500/10 text-pink-400",
  amber: "bg-amber-500/10 text-amber-400",
  red: "bg-red-500/10 text-red-400",
};

export function Badge({ children, variant = "violet", className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-medium ${variantClasses[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
