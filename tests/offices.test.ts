import assert from "node:assert/strict";
import { test } from "node:test";
import { localCities } from "../lib/job-rules";
import { jobPlaces, matchesCity } from "../lib/job-view";
import type { Job } from "../lib/jobs";
import { jobOffices, officeCodes } from "../lib/office-directory";

function job(board: string, city: string, location: string, extra: Partial<Job> = {}): Job {
  const base: Job = {
    id: `${board}-${location}-${extra.id ?? ""}`, sourceId: `${board}:1`, source: "employer", title: "Software Engineer", company: board,
    location, city, region: "bay", latitude: 37.7749, longitude: -122.4194, workMode: "Bay Area office",
    category: "Software engineering", applyUrl: "https://example.com", ...extra,
  };
  const offices = jobOffices(base, "bay");
  return offices.length ? { ...base, offices } : base;
}
const addresses = (row: Job) => row.offices?.map(({ address }) => address.split(",")[0]) ?? [];

test("finds every city a posting names without reading South San Francisco as San Francisco", () => {
  const names = (location: string) => localCities(location, "bay").map(({ name }) => name);
  assert.deepEqual(names("South San Francisco, CA"), ["South San Francisco"]);
  assert.deepEqual(names("Mountain View, CA; San Francisco, CA; Pittsburgh, PA"), ["San Francisco", "Mountain View"]);
});

test("places jobs at the employer's office for the listed city", () => {
  assert.deepEqual(addresses(job("greenhouse:anthropic", "San Francisco", "San Francisco, CA")), ["500 Howard Street"]);
  assert.deepEqual(addresses(job("greenhouse:pinterest", "Palo Alto", "Palo Alto, CA, US")), ["395 Page Mill Road"]);
  assert.deepEqual(addresses(job("greenhouse:pinterest", "San Francisco", "San Francisco, CA; Palo Alto, CA")), ["651 Brannan Street", "395 Page Mill Road"]);
});

test("never guesses: unknown boards, cities and buildings stay at the city center", () => {
  assert.deepEqual(addresses(job("ashby:anthropic", "San Francisco", "San Francisco, CA")), []);
  assert.deepEqual(addresses(job("greenhouse:anthropic", "Palo Alto", "Palo Alto, CA")), []);
  assert.deepEqual(addresses(job("greenhouse:waymo", "Mountain View", "Mountain View, CA", { officeCodes: ["US-MTV-RLS1"] })), []);
});

test("uses the building code on the posting", () => {
  assert.deepEqual(officeCodes(["Mountain View (US-MTV-EMF690)", "California", undefined]), ["US-MTV-EMF690"]);
  const place = (officeCodes?: string[]) => addresses(job("greenhouse:waymo", "Mountain View", "Mountain View, CA", { officeCodes }));
  assert.deepEqual(place(["US-MTV-EMF690"]), ["690 East Middlefield Road"]);
  assert.deepEqual(place(), ["680 East Middlefield Road"]);
});

test("prefers the address researched for the exact posting", () => {
  const research = { reviewedAt: "2026-12-08", address: "1 Main St, San Francisco, CA", addressSource: "https://example.com/a", point: [37.79, -122.39] as [number, number] };
  assert.deepEqual(addresses(job("greenhouse:anthropic", "San Francisco", "San Francisco, CA", { research })), ["1 Main St"]);
});

test("groups jobs by building and shows a multi-office job at each one", () => {
  const both = job("greenhouse:pinterest", "San Francisco", "San Francisco, CA; Palo Alto, CA");
  const one = job("greenhouse:pinterest", "San Francisco", "San Francisco, CA");
  const unknown = job("ashby:nobody", "San Francisco", "San Francisco, CA");
  const places = jobPlaces([both, one, unknown]);
  assert.deepEqual(places.map(({ jobs }) => jobs.length), [2, 1, 1]);
  assert.equal(places[2].office, undefined);
  assert.deepEqual(jobPlaces([both], "Palo Alto").map(({ city }) => city), ["Palo Alto"]);
});

test("a job listed in one city with its office next door matches both filters", () => {
  const stripe = job("greenhouse:stripe", "San Francisco", "San Francisco, Seattle");
  assert.equal(stripe.offices?.[0].city, "South San Francisco");
  assert.ok(matchesCity(stripe, "San Francisco") && matchesCity(stripe, "South San Francisco"));
  assert.equal(matchesCity(stripe, "Palo Alto"), false);
  assert.equal(jobPlaces([stripe], "San Francisco")[0].office?.city, "South San Francisco");
});
