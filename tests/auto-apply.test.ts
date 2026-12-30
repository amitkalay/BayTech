import assert from "node:assert/strict";
import { test } from "node:test";
import { missingForAutoApply, missingMessage, normalizeLinkedIn, parseProfileUpdate, roleFingerprint, scoreJob, selectWeeklyPicks, weekStart, type CandidateProfile } from "../lib/auto-apply";
import type { Job } from "../lib/jobs";
import { roleMatch } from "../lib/role-match";

const now = new Date("2026-12-14T16:00:00Z");

function job(id: string, overrides: Partial<Job> = {}): Job {
  return {
    id, sourceId: `greenhouse:acme:${[...id].map((letter) => letter.charCodeAt(0)).join("")}`, source: "employer", title: "Software Engineer", company: "Acme",
    location: "San Francisco, CA", city: "San Francisco", region: "bay", latitude: 0, longitude: 0,
    workMode: "Bay Area office", category: "Software engineering", applyUrl: `https://example.com/${id}`,
    postedAt: "2026-12-12T00:00:00Z", ...overrides,
  };
}

const profile: CandidateProfile = {
  id: "user-1", email: "candidate@example.com", auto_apply_enabled: true, weekly_limit: 5, region: "bay",
  roles: ["Software Engineer"], keywords: [], needs_sponsorship: false, include_remote: false,
};

test("weeks start on Monday in UTC", () => {
  assert.equal(weekStart(new Date("2026-12-14T16:00:00Z")), "2026-12-14");
  assert.equal(weekStart(new Date("2026-12-20T23:59:00Z")), "2026-12-14");
  assert.equal(weekStart(new Date("2026-12-13T12:00:00Z")), "2026-12-07");
});

test("picks the top five by default and never more than the weekly limit", () => {
  const jobs = Array.from({ length: 12 }, (_, index) => job(`j${index}`, { title: `Software Engineer ${index}` }));
  assert.equal(selectWeeklyPicks(jobs, profile, [], now).length, 5);
  assert.equal(selectWeeklyPicks(jobs, { ...profile, weekly_limit: 10 }, [], now).length, 10);
  assert.equal(selectWeeklyPicks(jobs, { ...profile, weekly_limit: 50 }, [], now).length, 10);
});

test("counts picks already queued this week against the limit", () => {
  const jobs = Array.from({ length: 8 }, (_, index) => job(`j${index}`, { title: `Engineer ${index}` }));
  const history = [0, 1, 2].map((index) => ({ job_key: `old-${index}`, role_fingerprint: `old-${index}`, week_start: "2026-12-14" }));
  assert.equal(selectWeeklyPicks(jobs, profile, history, now).length, 2);
  const lastWeek = history.map((item) => ({ ...item, week_start: "2026-12-07" }));
  assert.equal(selectWeeklyPicks(jobs, profile, lastWeek, now).length, 5);
});

test("never picks a posting or a repost of a role the candidate already had", () => {
  const original = job("a", { title: "Backend Engineer" });
  const repost = job("b", { title: "Backend  engineer" });
  const other = job("c", { title: "Frontend Engineer" });
  const history = [{ job_key: original.sourceId!, role_fingerprint: roleFingerprint(original), week_start: "2026-11-30" }];
  const picks = selectWeeklyPicks([original, repost, other], profile, history, now);
  assert.deepEqual(picks.map((pick) => pick.job.id), ["c"]);
  const fresh = selectWeeklyPicks([original, repost], profile, [], now);
  assert.equal(fresh.length, 1, "duplicate roles in the same feed are picked once");
});

test("ranks keyword matches and applies hard filters", () => {
  const ts = job("ts", { title: "TypeScript Engineer" });
  const java = job("java", { title: "Java Engineer", employerExcerpt: "We use JavaScript too" });
  const remote = job("remote", { title: "TypeScript Platform Engineer", workMode: "Remote option listed" });
  const lowPay = job("low", { title: "TypeScript Dev", pay: { ranges: [{ min: 90_000, max: 120_000 }], source: "", observedAt: "" } });
  const noSponsor = job("nos", { title: "TypeScript Lead", sponsorship: { status: "unavailable", text: "" } });
  const picky: CandidateProfile = { ...profile, keywords: ["TypeScript"], min_salary: 150_000, needs_sponsorship: true };
  const picks = selectWeeklyPicks([java, ts, remote, lowPay, noSponsor], picky, [], now);
  assert.deepEqual(picks.map((pick) => pick.job.id), ["ts", "java"], "keywords rank roles without ruling others out");
  assert.equal(scoreJob(job("p", { region: "portland" }), profile, now.valueOf()), null);
  assert.equal(scoreJob(job("f", { title: "Forward Deployed Engineer", category: "Forward deployed" }), profile, now.valueOf()), null);
});

test("validates profile fields", () => {
  assert.equal(normalizeLinkedIn("linkedin.com/in/ada-lovelace?trk=x"), "https://linkedin.com/in/ada-lovelace");
  assert.equal(normalizeLinkedIn(""), null);
  assert.throws(() => normalizeLinkedIn("https://evil.example/in/ada"));
  assert.throws(() => parseProfileUpdate({ weekly_limit: 11 }));
  assert.throws(() => parseProfileUpdate({ weekly_limit: 0 }));
  assert.deepEqual(parseProfileUpdate({ weekly_limit: 10, keywords: "Go, go , Rust," }), { weekly_limit: 10, keywords: ["Go", "Rust"] });
  assert.equal("email" in parseProfileUpdate({ email: "x@y.z" }), false);
});

test("matches the roles a candidate typed, at the level they typed", () => {
  const engineer = (title: string) => ({ title, category: "Software engineering" as const });
  assert.ok(roleMatch("Senior Software Engineer", engineer("Senior Software Engineer, Payments")) > roleMatch("Senior Software Engineer", engineer("Software Engineer, Payments")));
  assert.ok(roleMatch("sr. SWE", engineer("Senior Software Engineer")) > 0);
  assert.ok(roleMatch("Senior Software Engineer", engineer("Senior Backend Engineer")) > 0, "software engineer covers backend titles");
  assert.equal(roleMatch("Senior Software Engineer", engineer("Staff Software Engineer")), 0);
  assert.equal(roleMatch("Senior Software Engineer", engineer("Senior Staff Software Engineer")), 0);
  assert.equal(roleMatch("Account Executive", { title: "Manager, Account Executive", category: "Sales & partnerships" }), 0);
  assert.equal(roleMatch("Software Engineer", engineer("Software Engineer Intern")), 0);
  assert.equal(roleMatch("Frontend Engineer", engineer("Backend Engineer")), 0);
  assert.ok(roleMatch("Front-end engineer", engineer("Frontend Engineer, Growth")) > 0);
  assert.ok(roleMatch("FDE", { title: "Forward Deployed Engineer", category: "Forward deployed" }) > 0);
  assert.equal(roleMatch("Product Manager", { title: "Product Marketing Manager", category: "Marketing & communications" }), 0);
});

test("auto-apply follows typed roles into any category and combines several", () => {
  const sales = job("ae", { title: "Account Executive", category: "Sales & partnerships" });
  const engineer = job("se");
  assert.equal(scoreJob(sales, profile, now.valueOf()), null);
  const both = selectWeeklyPicks([sales, engineer], { ...profile, roles: ["Account Executive", "Software Engineer"] }, [], now);
  assert.equal(both.length, 2);
  assert.deepEqual(selectWeeklyPicks([sales, engineer], { ...profile, roles: [] }, [], now), []);
});

test("only picks roles the extension can submit", () => {
  assert.equal(selectWeeklyPicks([job("x", { sourceId: "ashby:acme:123" })], profile, [], now).length, 0);
});

test("names every detail auto-apply is missing", () => {
  const complete = { ...profile, full_name: "Ada Lovelace", resume_path: "u/r.pdf", linkedin_url: "https://www.linkedin.com/in/ada", phone: "+1 415 555 0123", location: "San Francisco", work_status: "authorized" as const };
  assert.deepEqual(missingForAutoApply(complete), []);
  const missing = missingForAutoApply({ ...complete, resume_path: null, linkedin_url: null });
  assert.deepEqual(missing, ["your resume", "your LinkedIn URL"]);
  assert.match(missingMessage(missing), /without your resume and your LinkedIn URL\. Add them/);
});

test("validates typed roles, phone and work authorization", () => {
  assert.deepEqual(parseProfileUpdate({ roles: [" Senior  Software Engineer ", "senior software engineer", "", "Forward Deployed Engineer"] }), { roles: ["Senior Software Engineer", "Forward Deployed Engineer"] });
  assert.equal(parseProfileUpdate({ roles: Array.from({ length: 30 }, (_, index) => `Role ${index}`) }).roles?.length, 10);
  assert.throws(() => parseProfileUpdate({ phone: "call me" }));
  assert.deepEqual(parseProfileUpdate({ work_status: "authorized_needs_sponsorship" }), { work_status: "authorized_needs_sponsorship", needs_sponsorship: true });
  assert.equal("region" in parseProfileUpdate({ region: "portland" }), false);
});
