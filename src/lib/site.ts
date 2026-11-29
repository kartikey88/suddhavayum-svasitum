export const SITE_NAME = "śuddhavāyuṁ śvasitum";
export const SITE_SLUG = "suddhavayum-svasitum";
export const SITE_DESCRIPTION =
  "A scientifically responsible family air-quality dashboard, personalized daily plan, and estimated low-emission impact tracker.";

export const ROUTES = {
  home: "/",
  setup: "/setup",
  today: "/today",
  impact: "/impact",
  about: "/about",
} as const;

export type NavItem = {
  readonly href: string;
  readonly label: string;
};

export const NAV_ITEMS = [
  { href: ROUTES.home, label: "Home" },
  { href: ROUTES.setup, label: "Setup" },
  { href: ROUTES.today, label: "Today" },
  { href: ROUTES.impact, label: "Impact" },
  { href: ROUTES.about, label: "About" },
] as const satisfies readonly NavItem[];
