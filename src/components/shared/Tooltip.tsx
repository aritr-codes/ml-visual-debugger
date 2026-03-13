import { useState, useRef, useEffect } from "react";
import {
  getGlossaryEntry,
  type GlossaryLevel,
} from "../../engine/education/glossary.ts";
import { useUIStore } from "../../store/ui-store.ts";

interface TooltipProps {
  /** The glossary entry ID (e.g., "linear_regression"). */
  termId: string;
  /** The visible label text. If omitted, uses the glossary term. */
  children?: React.ReactNode;
}

/**
 * Educational tooltip that shows glossary explanations on hover.
 * Respects the global tutorialMode toggle — when off, renders plain text.
 */
export function Tooltip({ termId, children }: TooltipProps) {
  const tutorialMode = useUIStore((s) => s.tutorialMode);
  const entry = getGlossaryEntry(termId);
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<GlossaryLevel>("beginner");
  const ref = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        ref.current &&
        !ref.current.contains(e.target as Node) &&
        tooltipRef.current &&
        !tooltipRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  if (!entry || !tutorialMode) {
    return <>{children ?? entry?.term ?? termId}</>;
  }

  const label = children ?? entry.term;

  return (
    <span
      ref={ref}
      className="relative inline-block"
      onMouseEnter={() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => setOpen(true), 300);
      }}
      onMouseLeave={() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => setOpen(false), 200);
      }}
    >
      <span className="border-b border-dashed border-violet-400 cursor-help text-violet-400">
        {label}
      </span>

      {open && (
        <div
          ref={tooltipRef}
          className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 bg-void-800 border border-void-700 rounded-xl shadow-xl p-3 text-left"
          onMouseEnter={() => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
          }}
          onMouseLeave={() => {
            timeoutRef.current = setTimeout(() => setOpen(false), 200);
          }}
        >
          {/* Arrow */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-void-800" />

          <div className="text-xs font-semibold text-violet-400 mb-1">
            {entry.term}
            <span className="ml-2 text-[10px] font-normal text-text-dim uppercase">
              {entry.category}
            </span>
          </div>

          {/* Level tabs */}
          <div className="flex gap-1 mb-2">
            {(["beginner", "intermediate", "advanced"] as const).map((lv) => (
              <button
                key={lv}
                onClick={(e) => {
                  e.stopPropagation();
                  setLevel(lv);
                }}
                className={`text-[10px] px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                  level === lv
                    ? "bg-violet-600 text-white"
                    : "bg-void-900 text-text-muted hover:bg-void-700"
                }`}
              >
                {lv}
              </button>
            ))}
          </div>

          <p className="text-xs text-text-secondary leading-relaxed">
            {entry.levels[level]}
          </p>
        </div>
      )}
    </span>
  );
}
