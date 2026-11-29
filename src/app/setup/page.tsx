import type { Metadata } from "next";
import { ButtonLink } from "@/components/button-link";
import { Container } from "@/components/container";
import { HouseholdSetupForm } from "@/components/household-setup-form";
import { PageIntro } from "@/components/page-intro";
import { ROUTES } from "@/lib/site";

export const metadata: Metadata = {
  title: "Household setup",
};

export default function SetupPage() {
  return (
    <Container className="py-10 sm:py-14">
      <PageIntro
        eyebrow="Feature 1 · Household onboarding"
        title="Household setup"
        lead="Configure your city and household habits to personalize your daily air-quality plan. Everything stays in this browser."
      />

      <div className="mt-8 max-w-3xl">
        <HouseholdSetupForm />
      </div>

      <section aria-labelledby="privacy-heading" className="mt-10 max-w-3xl">
        <h2 id="privacy-heading" className="text-xl font-bold tracking-tight">
          Privacy by design
        </h2>
        <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
          <li>No accounts and no server-side household profile database.</li>
          <li>
            Profile data is stored only in this browser using a versioned
            localStorage schema.
          </li>
          <li>
            No medical conditions, identification numbers, or browser
            geolocation are collected.
          </li>
        </ul>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <ButtonLink href={ROUTES.home} variant="secondary">
          Return home
        </ButtonLink>
        <ButtonLink href={ROUTES.today} variant="secondary">
          View air-quality dashboard
        </ButtonLink>
      </div>
    </Container>
  );
}
