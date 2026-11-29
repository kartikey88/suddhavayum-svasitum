"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Container } from "@/components/container";
import { PageIntro } from "@/components/page-intro";
import { ROUTES } from "@/lib/site";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (error.digest) {
      // Log only the digest, never a stack trace or user data.
      console.error(`Application error (digest: ${error.digest})`);
    }
  }, [error.digest]);

  return (
    <Container className="py-16">
      <PageIntro
        eyebrow="Error"
        title="Something went wrong"
        lead="The page could not be displayed. You can try again or return home."
      />
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Try again
        </button>
        <Link
          href={ROUTES.home}
          className="inline-flex items-center justify-center rounded-md border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
        >
          Return home
        </Link>
      </div>
    </Container>
  );
}
