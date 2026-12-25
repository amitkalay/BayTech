import type { Job } from "./jobs";
import type { JobOffice } from "./office-directory";

export type PayRange = { min: number; max: number; label?: string; currency?: string; unit?: "year" | "hour" | "unspecified" };
export type Sponsorship = { status: "available" | "unavailable"; text: string };
export type SalaryFilter = "any" | "posted" | number;
export type SponsorshipFilter = "any" | Sponsorship["status"];

export function formatPayRange(range: PayRange) {
  const currency = range.currency ?? "USD";
  const cadence = range.unit === "hour" ? "/hour" : range.unit === "unspecified" ? "" : "/year";
  const formatter = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 });
  const bounds = range.min === range.max ? formatter.format(range.min) : `${formatter.format(range.min)}–${formatter.format(range.max)}`;
  const amount = `${bounds} ${currency}${cadence}`;
  return range.label ? `${amount} (${range.label})` : amount;
}

export function postingLocation(job: Job) {
  return job.offices?.map(({ address }) => address).join(" · ") || job.research?.address || job.city;
}

export type JobPlace = {
  key: string;
  latitude: number;
  longitude: number;
  city: string;
  /** Missing when no street address is known and the pin marks the city center. */
  office?: JobOffice;
  jobs: Job[];
};

export function matchesCity(job: Job, city: string | null) {
  return !city || job.city === city || Boolean(job.offices?.some((office) => office.city === city));
}

/** One place per building. A job open in several offices appears at each of them. */
export function jobPlaces(jobs: Job[], city: string | null = null): JobPlace[] {
  const places = new Map<string, JobPlace>();
  for (const job of jobs) {
    const offices = job.offices ?? [];
    const inCity = city ? offices.filter((office) => office.city === city) : offices;
    const shown: (JobOffice | undefined)[] = inCity.length ? inCity : offices.length ? offices : [undefined];
    for (const office of shown) {
      const { latitude, longitude } = office ?? job;
      const key = `${office ? "office" : "city"}:${latitude},${longitude}`;
      const place = places.get(key);
      if (place) place.jobs.push(job);
      else places.set(key, { key, latitude, longitude, city: office?.city ?? job.city, office, jobs: [job] });
    }
  }
  return [...places.values()];
}

export function postingDetails(job: Job) {
  return {
    location: postingLocation(job),
    description: job.descriptionSource && job.description ? { text: job.description, source: job.descriptionSource } : undefined,
    salary: job.pay ? { ...job.pay, text: job.pay.statement ?? job.pay.ranges.map(formatPayRange).join(" · ") } : undefined,
    sponsorship: job.sponsorship,
  };
}

export function matchesPostingEvidence(job: Job, salary: SalaryFilter, sponsorship: SponsorshipFilter) {
  const ranges = (job.pay?.ranges ?? []).filter((range) => (range.currency ?? "USD") === "USD" && (range.unit ?? "year") === "year");
  if (sponsorship !== "any" && job.sponsorship?.status !== sponsorship) return false;
  if (salary === "any") return true;
  if (salary === "posted") return ranges.length > 0;
  return ranges.length > 0 && ranges.every((range) => range.min >= salary);
}

export function sponsorshipFromDescription(description: string): Sponsorship | undefined {
  // Match explicit offer/refusal statements only. Application questions and
  // requirements to confirm work authorization are not sponsorship evidence.
  const clauses = description.split(/(?<=[.!?])\s+/);
  const affirmative = [
    /\bthis (?:role|position) (?:is eligible|qualifies) for (?:employment )?visa sponsorship\b/i,
    /\b(?:employment )?visa sponsorship is available for this (?:role|position)\b/i,
    /\bwe (?:offer|provide) (?:employment )?visa sponsorship for this (?:role|position)\b/i,
  ];
  const negative = [
    /\bvisa sponsorship (?:is not available|is not offered|will not be provided) for this (?:role|position)\b/i,
    /\b(?:cannot|do not|are unable to|will not) (?:offer visa sponsorship|provide visa sponsorship|sponsor (?:employment )?visas) for this (?:role|position)\b/i,
    /\bthis (?:role|position) is not eligible for (?:employment )?visa sponsorship\b/i,
    /\bno (?:employment )?visa sponsorship (?:is )?available for this (?:role|position)\b/i,
  ];
  const statements = clauses.filter((line) => !line.includes("?") && line.length <= 320);
  const available = statements.find((line) => affirmative.some((pattern) => pattern.test(line)) &&
    !/\b(?:not|never|no|may|might)\b/i.test(line));
  const unavailable = statements.find((line) => negative.some((pattern) => pattern.test(line)));
  if (Boolean(available) === Boolean(unavailable)) return undefined;
  if (available) return { status: "available", text: available.trim() };
  if (unavailable) return { status: "unavailable", text: unavailable.trim() };
}
