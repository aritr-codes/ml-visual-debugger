interface SliderProps {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  className?: string;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  formatValue,
  className = "",
}: SliderProps) {
  const display = formatValue ? formatValue(value) : String(value);

  return (
    <div className={className}>
      {label && (
        <div className="flex justify-between items-center mb-1.5">
          <span className="text-xs text-text-secondary">{label}</span>
          <span className="text-xs text-violet-400 font-mono">{display}</span>
        </div>
      )}
      <input
        type="range"
        className="slider-void"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
