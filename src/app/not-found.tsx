import Link from "next/link";
import { Container } from "@/components/container";
import { PageIntro } from "@/components/page-intro";
import { ROUTES } from "@/lib/site";

export default function NotFound() {
  return (
    <Container className="py-16">
      <PageIntro
        eyebrow="404"
        title="Page not found"
        lead="The page you requested does not exist or has moved."
      />
      <p className="mt-6">
        <Link
          href={ROUTES.home}
          className="font-semibold text-accent underline decoration-2 underline-offset-4 hover:text-foreground"
        >
          Return home
        </Link>
      </p>
    </Container>
  );
}
