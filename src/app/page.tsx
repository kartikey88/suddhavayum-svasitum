import type { Metadata } from "next";
import { ButtonLink } from "@/components/button-link";
import { Card } from "@/components/card";
import { Container } from "@/components/container";
import { FeatureCard } from "@/components/feature-card";
import { HomepageAqiDashboard } from "@/components/homepage-aqi-dashboard";
import { PageIntro } from "@/components/page-intro";
import { StatusMessage } from "@/components/status-message";
import { ROUTES, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: SITE_NAME,
};

export default function HomePage() {
  return (
    <Container className="py-10 sm:py-14">
      <PageIntro
        eyebrow="Family air-quality planner"
        title={<span lang="sa">{SITE_NAME}</span>}
        lead="Understand local air quality, get a personalized daily protection plan, and track the estimated impact of lower-emission habits."
      />

      <div className="mt-6 flex flex-wrap gap-3">
        <ButtonLink href={ROUTES.setup}>Open household setup</ButtonLink>
        <ButtonLink href={ROUTES.about} variant="secondary">
          Read about the method
        </ButtonLink>
      </div>

      <div className="mt-8">
        <StatusMessage variant="success" title="All four core features active">
          Household onboarding, the Open-Meteo air-quality dashboard, the
          rule-grounded daily plan (with Gemini explanation and deterministic
          fallback), and the estimated impact tracker are ready to use.
        </StatusMessage>
      </div>

      <HomepageAqiDashboard />

      <section aria-labelledby="features-heading" className="mt-12">
        <h2 id="features-heading" className="text-2xl font-bold tracking-tight">
          What the application does
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Four focused features. No accounts, no social feed, no medical
          diagnosis.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <FeatureCard title="Household onboarding">
            Choose a city with explicit disambiguation, then describe household
            size, age groups, commute, outdoor activity, cooking, and
            ventilation habits. Data stays in this browser.
          </FeatureCard>
          <FeatureCard title="Air quality dashboard">
            See modelled PM2.5 and PM10 with provider timestamps, retrieval
            timestamps, cache status, and provider-supplied US or European AQI
            indicators from Open-Meteo.
          </FeatureCard>
          <FeatureCard title="AI daily plan">
            Deterministic rules decide which approved actions apply. Gemini only
            explains the approved plan, with Zod validation and a labelled
            rule-based fallback.
          </FeatureCard>
          <FeatureCard title="Impact tracker">
            Log public transport, carpool, genuinely avoided trips, and
            electricity savings. Transport kg CO₂e and electricity kg CO₂
            estimates are reported separately with documented factors.
          </FeatureCard>
        </div>
      </section>

      <section aria-labelledby="honesty-heading" className="mt-12">
        <h2 id="honesty-heading" className="text-2xl font-bold tracking-tight">
          How the product stays honest
        </h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <Card>
            <h3 className="text-lg font-semibold">Modelled, not measured</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Air quality values are labelled as modelled estimates, never as
              readings from a local ground monitoring station.
            </p>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold">Code decides, AI explains</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Environmental measurements, calculations, and safety policy stay
              in deterministic code. The language model cannot invent values.
            </p>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold">Estimated impact</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              CO₂e and CO₂ savings are estimates based on documented factors and
              stated assumptions, not measured or guaranteed reductions.
            </p>
          </Card>
          <Card>
            <h3 className="text-lg font-semibold">Private by default</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              No accounts, no profile database, and no medical information.
              Household data stays in this browser.
            </p>
          </Card>
        </div>
      </section>
    </Container>
  );
}
