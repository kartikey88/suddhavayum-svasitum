import { Container } from "@/components/container";
import { SITE_NAME } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <Container className="py-8 text-sm text-muted-foreground">
        <p>
          <span lang="sa" className="font-semibold text-foreground">
            {SITE_NAME}
          </span>{" "}
          is a family air-quality and low-emission habit planner.
        </p>
        <p className="mt-2">
          No accounts. No medical information. Browser-only household storage.
        </p>
      </Container>
    </footer>
  );
}
