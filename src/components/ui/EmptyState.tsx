import type { ElementType, ReactNode } from "react";

interface EmptyStateProps {
  icon: ElementType;
  message: string;
  children?: ReactNode;
}

export function EmptyState({ icon: Icon, message, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Icon size={40} className="text-text-dim mb-4 opacity-50" />
      <p className="text-sm text-text-muted mb-4">{message}</p>
      {children}
    </div>
  );
}
