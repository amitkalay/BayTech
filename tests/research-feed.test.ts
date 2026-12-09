import assert from "node:assert/strict";
import { test } from "node:test";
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
