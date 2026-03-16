import { useState } from "react";
import { useUIStore } from "../../store/ui-store.ts";
import { Badge } from "../ui/Badge.tsx";
import { Info, AlertTriangle, CheckCircle } from "lucide-react";
import type { Insight } from "../../engine/data/eda-insights.ts";

const TYPE_CONFIG = {
  info:    { variant: "blue"  as const, Icon: Info },
  warning: { variant: "amber" as const, Icon: AlertTriangle },
  success: { variant: "green" as const, Icon: CheckCircle },
};

interface Props {
  insights: Insight[];
}

export function InsightBadges({ insights }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const tutorialMode = useUIStore((s) => s.tutorialMode);

  if (insights.length === 0) return null;

  const expanded = insights.find((i) => i.id === expandedId) ?? null;

  return (
    <div className="mt-2 pt-2 border-t border-white/[0.06]">
      {/* Badge row */}
      <div className="flex gap-1.5 flex-wrap">
        {insights.map((insight) => {
          const { variant, Icon } = TYPE_CONFIG[insight.type];
          const isActive = insight.id === expandedId;
          return (
            <button
              key={insight.id}
              onClick={() => setExpandedId(isActive ? null : insight.id)}
              className={`cursor-pointer transition-opacity ${
                expandedId && !isActive ? "opacity-50" : ""
              }`}
            >
              <Badge
                variant={variant}
                className={`inline-flex items-center gap-1 ${
                  isActive ? "ring-1 ring-current font-semibold" : ""
                }`}
              >
                <Icon size={10} />
                {insight.badge}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Expanded detail panel */}
      {expanded && (
        <div
          className={`mt-2 px-3.5 py-2.5 rounded-lg border text-xs leading-relaxed ${
            expanded.type === "info"
              ? "bg-sky-500/[0.06] border-sky-500/15"
              : expanded.type === "warning"
                ? "bg-amber-500/[0.06] border-amber-500/15"
                : "bg-emerald-500/[0.06] border-emerald-500/15"
          }`}
        >
          <p className="text-text-secondary">
            {tutorialMode ? expanded.detail.beginner : expanded.detail.student}
          </p>
        </div>
      )}
    </div>
  );
}
