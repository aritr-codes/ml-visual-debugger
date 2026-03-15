import { useState } from "react";
import { GraduationCap, ChevronRight } from "lucide-react";
import { useNarrative } from "../../hooks/useNarrative.ts";
import type { TabId } from "../../store/ui-store.ts";

interface NarrativeBannerProps {
  tab: TabId;
}

export function NarrativeBanner({ tab }: NarrativeBannerProps) {
  const { banner } = useNarrative(tab);
  const [expanded, setExpanded] = useState(false);

  if (!banner) return null;

  return (
    <div className="rounded-xl border-l-[3px] border-violet-500/40 bg-violet-500/[0.05] px-4 py-2.5 mb-4">
      <div className="flex items-start gap-2">
        <GraduationCap className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
        <p className="text-sm text-zinc-300 flex-1 leading-snug">{banner.summary}</p>
        {banner.detail && (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="shrink-0 p-0.5 text-zinc-500 hover:text-zinc-300 transition-colors"
            aria-label={expanded ? "Collapse" : "Expand"}
          >
            <ChevronRight
              className={`w-4 h-4 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
            />
          </button>
        )}
      </div>
      {banner.detail && expanded && (
        <p className="text-xs text-zinc-400 pl-6 leading-relaxed mt-2">{banner.detail}</p>
      )}
    </div>
  );
}
