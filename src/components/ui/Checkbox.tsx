import { Check } from "lucide-react";

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

export function Checkbox({ checked, onChange, label, className = "", onClick }: CheckboxProps) {
  return (
    <label
      className={`inline-flex items-center gap-2.5 cursor-pointer select-none group ${className}`}
      onClick={onClick}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only"
      />
      <div
        className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center transition-all duration-150 ${
          checked
            ? "bg-violet-600 border-violet-600"
            : "bg-void-800 border border-void-700 group-hover:border-void-600"
        }`}
      >
        {checked && <Check size={10} className="text-white" strokeWidth={3} />}
      </div>
      {label && (
        <span className="text-sm text-text-secondary group-hover:text-text-primary transition-colors">
          {label}
        </span>
      )}
    </label>
  );
}
