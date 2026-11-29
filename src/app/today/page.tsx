import type { Metadata } from "next";
import { AirQualityDashboard } from "@/components/air-quality-dashboard";
import { ButtonLink } from "@/components/button-link";
import { Container } from "@/components/container";
import { DailyPlanPanel } from "@/components/daily-plan-panel";
import { PageIntro } from "@/components/page-intro";
import { ROUTES } from "@/lib/site";

export const metadata: Metadata = {
  title: "Today's air quality",
};

export default function TodayPage() {
  return (
    <Container className="py-10 sm:py-14">
      <PageIntro
        eyebrow="Features 2 & 3 · Air quality & daily plan"
        title="Today's air quality"
        lead="Modelled particulate matter and provider-supplied AQI estimates from Open-Meteo, paired with your personalized daily protection plan."
      />

      <div className="mt-8 space-y-10">
        <AirQualityDashboard />
        <DailyPlanPanel />
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink href={ROUTES.setup} variant="secondary">
          Household setup
        </ButtonLink>
        <ButtonLink href={ROUTES.about} variant="secondary">
          Read the methodology
        </ButtonLink>
      </div>
    </Container>
  );
}
