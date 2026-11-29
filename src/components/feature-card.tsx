import type { ReactNode } from "react";
import { Card } from "@/components/card";

type FeatureCardProps = {
  title: string;
  status?: string;
  children: ReactNode;
};

export function FeatureCard({
  title,
  status = "Available",
  children,
}: FeatureCardProps) {
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold">{title}</h3>
        <span className="shrink-0 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {status}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {children}
      </p>
    </Card>
  );
}
