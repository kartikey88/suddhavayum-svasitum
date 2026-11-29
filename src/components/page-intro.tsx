import type { ReactNode } from "react";

type PageIntroProps = {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
};

export function PageIntro({ eyebrow, title, lead }: PageIntroProps) {
  return (
    <div className="max-w-3xl">
      {eyebrow ? (
        <p className="text-sm font-semibold tracking-wide text-accent uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h1>
      {lead ? (
        <p className="mt-3 text-lg text-muted-foreground">{lead}</p>
      ) : null}
    </div>
  );
}
