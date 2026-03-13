interface ProgressBarProps {
  value: number; // 0-100
  label?: string;
  sublabel?: string;
  className?: string;
}

export function ProgressBar({ value, label, sublabel, className = "" }: ProgressBarProps) {
  return (
    <div className={className}>
      <div className="w-full h-1.5 bg-void-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-violet-600 to-violet-400 rounded-full animate-shimmer transition-[width] duration-300"
          style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        />
      </div>
      {(label || sublabel) && (
        <div className="flex justify-between mt-1.5">
          {label && <span className="text-xs text-text-muted">{label}</span>}
          {sublabel && (
            <span className="text-xs text-violet-400 font-mono">{sublabel}</span>
          )}
        </div>
      )}
    </div>
  );
}
