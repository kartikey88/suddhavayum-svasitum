import type { Metadata } from "next";
import { ButtonLink } from "@/components/button-link";
import { Container } from "@/components/container";
import { ImpactTracker } from "@/components/impact-tracker";
import { PageIntro } from "@/components/page-intro";
import { ROUTES } from "@/lib/site";

export const metadata: Metadata = {
  title: "Environmental impact",
};

export default function ImpactPage() {
  return (
    <Container className="py-10 sm:py-14">
      <PageIntro
        eyebrow="Feature 4 · Impact tracker"
        title="Environmental impact"
        lead="Track the estimated transport CO₂e and electricity CO₂ avoided by lower-emission habits, with documented emission factors and explicit assumptions."
      />

      <div className="mt-8">
        <ImpactTracker />
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink href={ROUTES.today} variant="secondary">
          Today&apos;s air quality
        </ButtonLink>
        <ButtonLink href={ROUTES.about} variant="secondary">
          Read the methodology
        </ButtonLink>
      </div>
    </Container>
  );
}
