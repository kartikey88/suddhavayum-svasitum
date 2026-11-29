import type { Metadata } from "next";
import { ButtonLink } from "@/components/button-link";
import { Container } from "@/components/container";
import { PageIntro } from "@/components/page-intro";
import { ROUTES, SITE_NAME } from "@/lib/site";

export const metadata: Metadata = {
  title: "About the method",
};

const phaseStatus = [
  { phase: "Phase 1 — Foundation", status: "Implemented" },
  { phase: "Phase 2 — Environmental data", status: "Implemented" },
  { phase: "Phase 3 — Household setup & AI daily plan", status: "Implemented" },
  { phase: "Phase 4 — Impact tracker", status: "Implemented" },
  { phase: "Phase 5 — Final quality review", status: "Implemented" },
];

export default function AboutPage() {
  return (
    <Container className="py-10 sm:py-14">
      <PageIntro
        eyebrow="Methodology, data sources, privacy, and limits"
        title="About the method"
        lead={`${SITE_NAME} is designed to be useful without overstating what environmental models or AI can tell a family.`}
      />

      <div className="mt-10 max-w-3xl space-y-10">
        <section aria-labelledby="mission-heading">
          <h2
            id="mission-heading"
            className="text-2xl font-bold tracking-tight"
          >
            Mission
          </h2>
          <p className="mt-3 text-muted-foreground">
            Help families in air-polluted cities understand local air quality,
            receive a personalized daily protection plan, learn practical ways
            to reduce personal exposure, and track the estimated transport CO₂e
            and electricity CO₂ impact of lower-emission habits.
          </p>
        </section>

        <section aria-labelledby="data-heading">
          <h2 id="data-heading" className="text-2xl font-bold tracking-tight">
            Data and methods
          </h2>
          <div className="mt-3 space-y-3 text-muted-foreground">
            <p>
              Environmental data comes from the Open-Meteo Geocoding API and the
              Open-Meteo Air Quality API, which provides CAMS model output.
              Responses are validated on the server with Zod and cached in
              memory for 10 minutes.
            </p>
            <p>
              The air-quality indicator is an “EPA-breakpoint-based modelled
              indicator”. It is not an official EPA AQI, an official CPCB AQI, a
              regulatory AQI, or a ground-monitoring AQI. EPA particulate-matter
              breakpoints are defined using 24-hour concentration averaging; a
              custom rolling average of modelled hourly values is not equivalent
              to a regulatory 24-hour block average.
            </p>
            <p>
              The AI layer follows one rule: code decides, AI explains.
              Deterministic code selects approved candidate actions from
              validated environmental facts and household constraints. Gemini
              may explain that approved plan, but it does not calculate
              measurements or change safety policy. If AI is unavailable, the
              application shows rule-based guidance and says so.
            </p>
            <p>
              Impact values are estimates. They use versioned emission factors
              (UK DESNZ 2024 transport CO₂e proxies and CEA India FY 2024–25 /
              FY 2025–26 electricity CO₂ factors) with documented sources,
              boundaries, assumptions, and uncertainty. They are never described
              as measured or guaranteed savings.
            </p>
          </div>
        </section>

        <section aria-labelledby="privacy-heading">
          <h2
            id="privacy-heading"
            className="text-2xl font-bold tracking-tight"
          >
            Privacy
          </h2>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li>No accounts and no authentication.</li>
            <li>No database for household profiles or impact history.</li>
            <li>
              Household profile and impact history are stored only in this
              browser with versioned localStorage schemas.
            </li>
            <li>
              No medical conditions, medical history, identification numbers, or
              browser geolocation are collected.
            </li>
            <li>
              A Delete my data control on the Setup page removes every
              application-owned localStorage key.
            </li>
            <li>
              Only normalized household profile facts, validated environmental
              facts, and approved deterministic guidance are sent to Gemini when
              configured. API credentials remain server-side and are never sent
              to the browser.
            </li>
          </ul>
        </section>

        <section aria-labelledby="safety-heading">
          <h2 id="safety-heading" className="text-2xl font-bold tracking-tight">
            Safety and limitations
          </h2>
          <div className="mt-3 space-y-3 text-muted-foreground">
            <p>
              This application does not provide medical advice, diagnosis, or
              treatment. It does not prescribe medication or dosage and does not
              promise protection or health outcomes. For chest pain, severe
              breathlessness, or fainting, seek urgent medical care.
            </p>
            <p>
              Air-quality values are modelled estimates for a grid location, not
              measurements from a local monitoring station. Model output has
              spatial and temporal uncertainty. The interface shows timestamps,
              cache status, and source attribution rather than implying more
              precision than the data supports.
            </p>
            <p>
              Estimated CO₂e (transport) and CO₂ (electricity) values are based
              on stated assumptions and factors. They are not a measured carbon
              account.
            </p>
          </div>
        </section>

        <section aria-labelledby="status-heading">
          <h2 id="status-heading" className="text-2xl font-bold tracking-tight">
            Project status
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">
                Implementation status by project phase
              </caption>
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className="py-2 pr-4 font-semibold">
                    Phase
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {phaseStatus.map((row) => (
                  <tr key={row.phase} className="border-b border-border">
                    <td className="py-2 pr-4">{row.phase}</td>
                    <td className="py-2">{row.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            All four core features (household setup, Open-Meteo air-quality
            dashboard, deterministic/Gemini daily plan, and environmental impact
            tracker) are implemented. Live upstream API calls and production
            deployment are not verified by the automated test suite.
          </p>
        </section>
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <ButtonLink href={ROUTES.home} variant="secondary">
          Return home
        </ButtonLink>
        <ButtonLink href={ROUTES.today} variant="secondary">
          Today&apos;s air quality
        </ButtonLink>
      </div>
    </Container>
  );
}
