import { AlertTriangle } from "lucide-react";

interface SmartAnnotationProps {
  type: "badge" | "hint" | "warning";
  text: string;
  variant?: "green" | "amber" | "red" | "violet";
}

const BADGE_COLORS = {
  green: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  amber: "bg-amber-500/15 text-amber-400 border-amber-500/20",
  red: "bg-red-500/15 text-red-400 border-red-500/20",
  violet: "bg-violet-500/15 text-violet-400 border-violet-500/20",
};

export function SmartAnnotation({ type, text, variant = "violet" }: SmartAnnotationProps) {
  if (type === "badge") {
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${BADGE_COLORS[variant]}`}
      >
        {text}
      </span>
    );
  }

  if (type === "hint") {
    return (
      <span className="text-[11px] italic text-zinc-500 leading-snug">{text}</span>
    );
  }

  // warning
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-amber-400">
      <AlertTriangle className="w-3 h-3" />
      {text}
    </span>
  );
}
