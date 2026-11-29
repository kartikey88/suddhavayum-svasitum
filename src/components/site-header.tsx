import Link from "next/link";
import { Container } from "@/components/container";
import { SiteNav } from "@/components/site-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { ROUTES, SITE_NAME } from "@/lib/site";

function BrandMark() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      className="h-6 w-6 text-accent"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 8h9a3 3 0 1 0-3-3" />
      <path d="M4 12h13a3 3 0 1 1-3 3" />
      <path d="M4 16h6" />
    </svg>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <Container className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href={ROUTES.home}
          className="inline-flex items-center gap-2 self-start rounded-md"
        >
          <BrandMark />
          <span lang="sa" className="text-lg font-semibold tracking-tight">
            {SITE_NAME}
          </span>
        </Link>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <SiteNav />
          <ThemeToggle />
        </div>
      </Container>
    </header>
  );
}
