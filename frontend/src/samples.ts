import type { ProjectType } from "./types";

export interface SampleRequest {
  label: string;
  projectType: ProjectType;
  text: string;
}

export const PROJECT_TYPE_OPTIONS: { id: ProjectType; label: string; hint: string }[] = [
  { id: "general", label: "General Project", hint: "Standard scope, budget, deadline, assets, acceptance" },
  { id: "marketing_site", label: "Marketing Website", hint: "Adds SEO, analytics, page count, copy/photos" },
  { id: "ecommerce", label: "E-commerce Store", hint: "Adds SKU catalog, payment/tax, shipping & fulfillment" },
  { id: "saas_mvp", label: "SaaS / Web App MVP", hint: "Adds auth/roles, data model & API integrations" },
  { id: "mobile_app", label: "Mobile App", hint: "Adds App Store publishing, offline/push, OS targets" },
];

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    label: "Dental Clinic (Vague)",
    projectType: "marketing_site",
    text: "Hi! Can you build a modern website for our dental clinic quickly? It should look clean and professional and let patients reach out to us.",
  },
  {
    label: "Shopify Redesign",
    projectType: "ecommerce",
    text: "We want to revamp our Shopify store before the holiday sale next month. Needs better UX, faster checkout, and mobile optimization. Budget is flexible if it's worth it.",
  },
  {
    label: "SaaS Billing MVP",
    projectType: "saas_mvp",
    text: "We are launching a multi-tenant B2B analytics web app with role-based access control, Stripe subscriptions, and Slack alerts. Target launch in 8 weeks with a $12,000 budget.",
  },
  {
    label: "Fitness App MVP",
    projectType: "mobile_app",
    text: "Looking for someone to build a simple fitness tracking app like Strava but for yoga. Need iOS and Android ASAP. Let me know your quote.",
  },
];
