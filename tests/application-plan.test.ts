import assert from "node:assert/strict";
import { test } from "node:test";
import { answerKey, canFillForm, planApplication } from "../lib/application-plan";
import type { CandidateProfile } from "../lib/auto-apply";

const profile: CandidateProfile = {
  id: "u", email: "ada@example.com", full_name: "Ada King Lovelace", phone: "+1 415 555 0123", location: "San Francisco, California",
  linkedin_url: "https://www.linkedin.com/in/ada", resume_path: "u/r.pdf", work_status: "authorized",
  auto_apply_enabled: true, weekly_limit: 5, region: "bay", roles: ["Software Engineer"], keywords: [], needs_sponsorship: false, include_remote: false,
};
const question = (label: string, name: string, type: string, values: string[] = [], required = true) =>
  ({ label, required, fields: [{ name, type, values: values.map((item, value) => ({ label: item, value })) }] });
const yesNo = ["Yes", "No"];
const authorized = "Are you legally authorized to work in the country where the job is located?";
const sponsor = "Will you now or in the future require company sponsorship to retain or extend your work authorization?";
const form = (questions: unknown[], extra = {}) => ({ questions: [
  question("First Name", "first_name", "input_text"), question("Last Name", "last_name", "input_text"),
  question("Email", "email", "input_text"), question("Resume/CV", "resume", "input_file"), ...questions], ...extra });
const answered = (plan: ReturnType<typeof planApplication>, name: string) => plan.fields.find((field) => field.name === name)?.value;

test("fills what the account states", () => {
  const plan = planApplication("acme", "1", form([
    question("LinkedIn Profile", "q1", "input_text", [], false), question(authorized, "q2", "multi_value_single_select", yesNo),
    question(sponsor, "q3", "multi_value_single_select", yesNo)], { location_questions: [{ required: true }] }), profile);
  assert.deepEqual(plan.open, []);
  assert.equal(answered(plan, "last_name"), "King Lovelace");
  assert.equal(answered(plan, "q1"), profile.linkedin_url);
  assert.equal(answered(plan, "q2"), "Yes");
  assert.equal(answered(plan, "q3"), "No");
  assert.equal(answered(plan, "location"), profile.location);
});

test("work authorization answers follow the candidate's status and never guess", () => {
  const raw = form([question(authorized, "q2", "multi_value_single_select", yesNo), question(sponsor, "q3", "multi_value_single_select", yesNo),
    question("Do you require visa sponsorship?", "q4", "multi_value_single_select", yesNo),
    question("Are you authorized to work in the locations you selected?", "q5", "multi_value_single_select", yesNo)]);
  const later = planApplication("acme", "1", raw, { ...profile, work_status: "authorized_needs_sponsorship" });
  assert.equal(answered(later, "q2"), "Yes");
  assert.equal(answered(later, "q3"), "Yes");
  assert.deepEqual(later.open.map((item) => item.name), ["q4", "q5"]);
  const none = planApplication("acme", "1", raw, { ...profile, work_status: "needs_sponsorship" });
  assert.equal(answered(none, "q2"), "No");
  assert.equal(answered(none, "q4"), "Yes");
});

test("asks the candidate about agreements, history and self-identification", () => {
  const plan = planApplication("acme", "1", form([
    question("Agreement to Arbitrate", "q1", "multi_value_single_select", ["I agree"]), question("Why Acme?", "q2", "textarea"),
    question("Anything else?", "q3", "textarea", [], false)],
  { demographic_questions: { questions: [{ id: 7, label: "Gender", required: true, type: "multi_value_single_select", answer_options: [{ id: 1, label: "I don't wish to answer" }] }] } }), profile);
  assert.deepEqual(plan.open.map((item) => item.name), ["q1", "q2", "7"]);
  assert.equal(plan.open[2].demographic, true);
});

test("reuses answers for the same employer and only suggests them to others", () => {
  const raw = form([question("Have you worked here before?", "q1", "multi_value_single_select", yesNo)]);
  const saved = { ...profile, saved_answers: { [answerKey("acme", "Have you worked here before?")]: "No" } };
  assert.equal(answered(planApplication("acme", "2", raw, saved), "q1"), "No");
  const other = planApplication("globex", "3", raw, saved);
  assert.equal(other.open[0].suggestion, "No");
  const changed = form([question("Have you worked here before?", "q1", "multi_value_single_select", ["Never", "Once"])]);
  assert.equal(planApplication("acme", "2", changed, saved).open.length, 1, "an answer the form no longer offers is asked again");
});

test("skips forms with sections BayTech can't fill", () => {
  assert.equal(canFillForm(form([])), true);
  assert.equal(canFillForm(form([], { education: "education_required" })), false);
  assert.equal(canFillForm(form([question("Upload a grid", "q", "unknown_type")])), false);
  assert.equal(canFillForm({}), false);
});
