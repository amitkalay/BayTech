import { projectEmployerPosting, projectPostingMarkup, sourceParts } from "../lib/employer-posting";
import { ashbyCompensation, equityDisclosure, isBaseSalaryLabel } from "../lib/compensation";
import assert from "node:assert/strict";
import { test } from "node:test";
import { matchesPostingEvidence, postingDetails, sponsorshipFromDescription } from "../lib/job-view";
import { mergeResearch, postingKey, projectSnapshot } from "../lib/research-feed";

const checkedAt = "2026-12-08T10:00:00Z";
const expiresAt = "2026-12-11T10:00:00Z";
const now = Date.parse(checkedAt) + 60_000;
const address = "101 2nd Street, San Francisco, CA 94105";
const id = "ashby:acme:job-a";
const url = "https://jobs.ashbyhq.com/acme/job-a/application";

const opening = {
  id, company: "Acme", title: "Senior Software Engineer", location: "San Francisco, CA",
  applyUrl: url, offices: [{ city: "San Francisco", region: "bay" }],
  remoteListed: false, applicationEvidence: "ashby-listed-application-route",
};
const release = { schemaVersion: 2, checkedAt, expiresAt, items: [opening] };
const research = {
  reviewedAt: checkedAt,
  roles: { [id]: { location: { precision: "street", address, source: url } } },
};
const worksites = { points: { [address]: { city: "SAN FRANCISCO", coordinates: [-122.399, 37.788] } } };

test("merges exact posting IDs while preserving the live apply URL and ID", () => {
  const snapshot = projectSnapshot(release, research, worksites);
  const row = snapshot.jobs.get(id)!;
  const sourceId = postingKey("ashby", "ACME", "JOB-A");
  const live = { ...row, id: "existing-id", sourceId, source: "employer" as const, applyUrl: "https://example.com/apply", research: undefined };
  const results = mergeResearch([live], new Set(["ashby:acme"]), snapshot, now);
  assert.equal(results.jobs.length, 1);
  assert.equal(results.jobs[0].id, live.id);
  assert.equal(results.jobs[0].applyUrl, live.applyUrl);
  assert.deepEqual(results.jobs[0].research?.point, [37.788, -122.399]);
  assert.equal(results.research?.enriched, 1);
});

test("never revives a posting missing from a healthy board or adds it after expiry", () => {
  const snapshot = projectSnapshot(release, research, worksites);
  assert.equal(mergeResearch([], new Set(["ashby:acme"]), snapshot, now).jobs.length, 0);
  assert.equal(mergeResearch([], new Set(), snapshot, Date.parse(expiresAt)).jobs.length, 0);
  assert.equal(mergeResearch([], new Set(), snapshot, now).jobs[0].checkedAt, checkedAt);
  const row = snapshot.jobs.get(id)!;
  assert.equal(mergeResearch([row], new Set(), null, now).jobs.length, 1);
});

test("rejects generic Bay Area inference, remote roles, unsafe links and unsupported releases", () => {
  for (const fields of [{ remoteListed: true }, { location: "Bay Area, California" }, { applyUrl: "javascript:void(0)" }]) {
    const snapshot = projectSnapshot({ ...release, items: [{ ...opening, ...fields }] }, research, worksites);
    assert.equal(snapshot.jobs.size, 0);
  }
  assert.throws(() => projectSnapshot({ ...release, schemaVersion: 1 }, research, worksites), /Unsupported/);
});

test("degrades to a city pin when the geocode does not belong to the listed office", () => {
  const wrongCity = { points: { [address]: { city: "SAN FRANCISCO", coordinates: [-73.99, 40.72] } } };
  const snapshot = projectSnapshot(release, research, wrongCity);
  const row = snapshot.jobs.get(id)!;
  assert.equal(row.research?.address, address);
  assert.equal(row.research?.point, undefined);
  assert.equal(row.latitude, 37.7749);
});

test("filters on posted annual USD ranges only and carries direct description sources", () => {
  const evidence = {
    ...research,
    roles: { [id]: {
      ...research.roles[id],
      brief: { source: url, responsibilities: ["Build engineering systems."] },
      listingDetails: { source: url, observedAt: checkedAt, pay: [
        { min: 150_000, max: 180_000, unit: "year", currency: "USD" },
        { min: 180_000, max: 200_000, unit: "year", currency: "CAD" },
        { min: 80, max: 130, unit: "hour", currency: "USD" },
      ] },
    } },
  };
  const snapshot = projectSnapshot(release, evidence, worksites);
  const row = snapshot.jobs.get(id)!;
  assert.equal(postingDetails(row).description?.source, url);
  assert.equal(row.pay?.ranges.length, 1);
  assert.equal(matchesPostingEvidence(row, 150_000, "any"), true);
  assert.equal(matchesPostingEvidence(row, 175_000, "any"), false);
  assert.equal(matchesPostingEvidence(row, "any", "available"), false);
  assert.equal(mergeResearch([{ ...row, pay: undefined }], new Set(), snapshot, Date.parse(expiresAt)).jobs[0].pay, undefined);
});

test("sponsorship requires an explicit statement for the individual role", () => {
  assert.equal(sponsorshipFromDescription("Visa sponsorship is available for this position.")?.status, "available");
  assert.equal(sponsorshipFromDescription("We are unable to sponsor visas for this position.")?.status, "unavailable");
  assert.equal(sponsorshipFromDescription("Will you now or later need visa sponsorship?"), undefined);
  assert.equal(sponsorshipFromDescription("Must be authorized to work in the United States."), undefined);
  assert.equal(sponsorshipFromDescription("Visa sponsorship may be available for this position."), undefined);
});


test("offers an explicitly listed remote option without inferring it from a flag alone", () => {
  const item = { ...opening, location: "San Francisco, CA; United States Remote", remoteListed: true };
  const snapshot = projectSnapshot({ ...release, items: [item] }, research, worksites);
  assert.equal(snapshot.jobs.get(id)?.workMode, "Remote option listed");
});

test("base salary stays separate from total compensation and equity stays source backed", () => {
  assert.equal(isBaseSalaryLabel("Estimated base salary, not including equity value"), true);
  assert.equal(isBaseSalaryLabel("Base Salary and Bonus"), false);
  assert.equal(isBaseSalaryLabel("Includes Base + Bonus"), false);
  assert.equal(isBaseSalaryLabel(undefined), false);
  assert.deepEqual(equityDisclosure("Equity: 0.1%–0.2%", url), { text: "0.1%–0.2%", source: url });
  assert.deepEqual(equityDisclosure("This role is eligible for equity.", url), { text: "Equity offered", source: url });
  assert.equal(equityDisclosure("Not eligible for equity.", url), undefined);
  assert.equal(equityDisclosure("Salary excludes equity.", url), undefined);
  const evidence = {
    ...research,
    roles: { [id]: { listingDetails: { source: url, observedAt: checkedAt,
      pay: [{ min: 150_000, max: 180_000, unit: "year", currency: "USD", label: "Base Salary. This role is eligible for equity." }],
    } } },
  };
  const snapshot = projectSnapshot(release, evidence, worksites);
  const row = snapshot.jobs.get(id)!;
  assert.equal(row.equity?.source, url);
  assert.equal(row.pay?.ranges.filter((range) => isBaseSalaryLabel(range.label)).length, 1);
});

test("reads separate structured salary and equity tiers from an employer board", () => {
  const { pay, equity } = ashbyCompensation({ compensationTiers: [{ title: "San Francisco", components: [
    { compensationType: "Salary", currencyCode: "USD", interval: "1 YEAR", minValue: 150_000, maxValue: 200_000 },
    { compensationType: "Bonus", currencyCode: "USD", interval: "1 YEAR", minValue: 10_000, maxValue: 25_000 },
    { compensationType: "EquityPercentage", minValue: 0.1, maxValue: 0.25 },
  ] }] }, url, checkedAt);
  assert.deepEqual(pay?.ranges, [{ min: 150_000, max: 200_000, label: "Base salary · San Francisco" }]);
  assert.deepEqual(equity, { text: "0.1%–0.25% (San Francisco)", source: url });
  const offered = ashbyCompensation({ summaryComponents: [{ compensationType: "EquityPercentage" }] }, url, checkedAt);
  assert.deepEqual(offered.equity, { text: "Equity offered", source: url });
});

test("keeps Portland listings behind the Portland feed request", () => {
  const portland = { ...opening, location: "Hillsboro, OR", offices: [{ city: "Hillsboro", region: "portland" }] };
  const snapshot = projectSnapshot({ ...release, items: [portland] }, research, worksites, "portland");
  assert.equal(mergeResearch([], new Set(), snapshot, now).jobs.length, 0);
  const [role] = mergeResearch([], new Set(), snapshot, now, "portland").jobs;
  assert.equal(role.city, "Hillsboro");
  assert.equal(role.workMode, "Portland office");
});

test("preserves employer wording and the explicitly hourly cadence", () => {
  const evidence = projectEmployerPosting("greenhouse", {
    content: "&lt;h2&gt;What you’ll do&lt;/h2&gt;&lt;p&gt;Build &amp; ship software.&lt;/p&gt;&lt;p&gt;Review your work.&lt;/p&gt;",
    pay_input_ranges: [{ min_cents: 6000, max_cents: 7000, currency_type: "USD", title: "Hourly pay" }],
  }, url, checkedAt);
  assert.match(evidence.description ?? "", /What you’ll do\s+Build & ship software\.\s+Review your work\./);
  assert.deepEqual(evidence.pay?.ranges, [{ min: 60, max: 70, currency: "USD", unit: "hour", label: "Hourly pay" }]);
  const row = projectSnapshot(release, research, worksites).jobs.get(id)!;
  assert.equal(matchesPostingEvidence({ ...row, pay: evidence.pay }, "posted", "any"), false);
});

test("includes Lever requirements and closing text in the original order", () => {
  const evidence = projectEmployerPosting("lever", {
    descriptionPlain: "Build software.",
    lists: [{ text: "Requirements", content: "<li>Review code.</li>" }],
    additionalPlain: "Apply online.",
  }, url, checkedAt);
  assert.match(evidence.description ?? "", /Build software\.\s+Requirements[\s\S]*Review code\.\s+Apply online\./);
});

test("surfaces an explicit employer pay quote without guessing currency or cadence", () => {
  const role = projectSnapshot(release, research, worksites).jobs.get(id)!;
  const evidence = projectEmployerPosting("ashby", {
    descriptionPlain: "The base salary range for this position is $150,000–$180,000. Review code.",
  }, url, checkedAt);
  assert.equal(evidence.pay?.statement, "base salary range for this position is $150,000–$180,000");
  assert.equal(matchesPostingEvidence({ ...role, pay: evidence.pay }, "posted", "any"), false);
  assert.equal(projectEmployerPosting("ashby", { descriptionPlain: "Manage an annual budget of $150,000–$180,000." }, url, checkedAt).pay, undefined);
});

test("only accepts current structured markup for the exact employer role", () => {
  const role = projectSnapshot(release, research, worksites).jobs.get(id)!;
  const markup = {
    "@type": "JobPosting", title: role.title, url,
    description: "<p>Build &amp; ship.</p><p>Review code.</p>",
    baseSalary: { currency: "USD", value: { unitText: "YEAR", minValue: 150000, maxValue: 180000 } },
  };
  const html = (value: object) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const evidence = projectPostingMarkup(html(markup), role, url, checkedAt);
  assert.match(evidence?.description ?? "", /Build & ship\.\s+Review code\./);
  assert.equal(evidence?.pay?.ranges[0].unit, "year");
  assert.equal(projectPostingMarkup(html({ ...markup, url: url.replace("job-a", "job-b") }), role, url, checkedAt), undefined);
  assert.equal(projectPostingMarkup(html({ ...markup, validThrough: "2020-01-01" }), role, url, checkedAt), undefined);
});

test("uses the employer-published board casing and excludes withdrawn snapshot roles", () => {
  const snapshot = projectSnapshot(release, research, worksites);
  const row = snapshot.jobs.get(id)!;
  assert.equal(sourceParts({ ...row, applyUrl: url.replace("/acme/", "/Acme/") })?.board, "Acme");
  const withdrawn = { [id]: { observedAt: new Date(now).toISOString() } };
  const oldStatus = { [id]: { observedAt: new Date(Date.parse(checkedAt) - 1000).toISOString() } };
  assert.equal(mergeResearch([], new Set(), snapshot, now, "bay", withdrawn).jobs.length, 0);
  assert.equal(mergeResearch([], new Set(), snapshot, now, "bay", withdrawn).research?.added, 0);
  assert.equal(mergeResearch([], new Set(), snapshot, now, "bay", oldStatus).jobs.length, 1);
  assert.equal(mergeResearch([{ ...row, source: "employer" }], new Set(), snapshot, now, "bay", withdrawn).jobs.length, 1);
});
