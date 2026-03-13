import { useEffect } from "react";
import { useUIStore } from "../../store/ui-store.ts";
import type { Toast as ToastType } from "../../store/ui-store.ts";
import { CheckCircle, XCircle, AlertTriangle, Info, X } from "lucide-react";

const ICONS = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const BORDER_COLORS = {
  success: "border-l-violet-400",
  error: "border-l-red-500",
  warning: "border-l-amber-500",
  info: "border-l-blue-400",
};

const ICON_COLORS = {
  success: "text-violet-400",
  error: "text-red-400",
  warning: "text-amber-400",
  info: "text-blue-400",
};

function ToastItem({ toast }: { toast: ToastType }) {
  const removeToast = useUIStore((s) => s.removeToast);
  const Icon = ICONS[toast.type];

  useEffect(() => {
    const timer = setTimeout(() => {
      removeToast(toast.id);
    }, toast.duration ?? 4000);
    return () => clearTimeout(timer);
  }, [toast.id, toast.duration, removeToast]);

  return (
    <div
      className={`flex items-start gap-3 bg-void-800/95 backdrop-blur-sm border border-white/10 ${BORDER_COLORS[toast.type]} border-l-[3px] rounded-lg shadow-xl px-4 py-3 min-w-[280px] max-w-[400px] animate-toast-enter`}
    >
      <Icon size={16} className={`${ICON_COLORS[toast.type]} flex-shrink-0 mt-0.5`} />
      <p className="text-sm text-text-primary flex-1">{toast.message}</p>
      <button
        onClick={() => removeToast(toast.id)}
        className="text-text-dim hover:text-text-muted transition-colors flex-shrink-0 cursor-pointer"
      >
        <X size={14} />
      </button>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useUIStore((s) => s.toasts);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
