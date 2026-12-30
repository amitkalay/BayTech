import { convert } from "html-to-text";
import type { CandidateProfile, SavedAnswers } from "./auto-apply";

export type QuestionOption = { label: string; value: string };
export type FormQuestion = {
  /** Field name on the employer's form. */
  name: string;
  label: string;
  type: "text" | "textarea" | "select" | "multiselect" | "file";
  required: boolean;
  options: QuestionOption[];
  help?: string;
  /** Voluntary self-identification questions some employers still make mandatory. */
  demographic?: boolean;
};
export type FilledField = { name: string; label: string; type: FormQuestion["type"] | "location"; value: string | string[] };
export type OpenQuestion = FormQuestion & { key: string; suggestion?: string | string[] };
export type ApplicationPlan = { formUrl: string; fields: FilledField[]; open: OpenQuestion[] };

type Raw = Record<string, unknown>;
const list = (value: unknown): Raw[] => Array.isArray(value) ? value.filter((item) => item && typeof item === "object") as Raw[] : [];
const text = (value: unknown) => typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
const plain = (value: unknown) => {
  const raw = text(value);
  const html = /&lt;[a-z]/i.test(raw) ? convert(raw, { wordwrap: false }) : raw;
  return html ? convert(html, { wordwrap: false }).trim() : "";
};

const fieldTypes: Record<string, FormQuestion["type"]> = {
  input_text: "text", textarea: "textarea", input_file: "file",
  multi_value_single_select: "select", multi_value_multi_select: "multiselect",
};

export function greenhouseParts(jobKey: string) {
  const match = /^greenhouse:([a-z0-9_-]{1,120}):(\d{1,20})$/.exec(jobKey);
  return match ? { board: match[1], id: match[2] } : null;
}

/** Greenhouse hosts this form for every board, including employers with their own careers site. */
export function greenhouseFormUrl(board: string, id: string) {
  return `https://job-boards.greenhouse.io/embed/job_app?for=${board}&token=${id}`;
}

/** Reads the questions in a Greenhouse `?questions=true` response. */
export function readGreenhouseForm(raw: unknown): { questions: FormQuestion[]; needsLocation: boolean } {
  const posting = (raw && typeof raw === "object" ? raw : {}) as Raw;
  const questions: FormQuestion[] = [];
  for (const question of list(posting.questions)) {
    // A resume question offers a file or pasted text; the first field is the file.
    const field = list(question.fields)[0];
    const type = fieldTypes[text(field?.type)];
    if (!field || !type) {
      if (question.required === true && text(field?.type) !== "input_hidden") throw new Error("This form has a question BayTech can’t read.");
      continue;
    }
    questions.push({
      name: text(field.name), label: plain(question.label), type, required: question.required === true,
      options: list(field.values).map((option) => ({ label: text(option.label), value: text(option.value) })),
      help: plain(question.description) || undefined,
    });
  }
  const demographic = posting.demographic_questions as Raw | null | undefined;
  for (const question of list(demographic?.questions)) {
    questions.push({
      name: text(question.id), label: plain(question.label), required: question.required === true, demographic: true,
      type: fieldTypes[text(question.type)] ?? "select",
      options: list(question.answer_options).map((option) => ({ label: text(option.label), value: text(option.id) })),
    });
  }
  return { questions, needsLocation: list(posting.location_questions).some((item) => item.required === true) };
}

/** Some employers also require a full education or work history section, which BayTech doesn't fill yet. */
export function canFillForm(raw: unknown) {
  const posting = (raw && typeof raw === "object" ? raw : {}) as Raw;
  if (posting.education === "education_required" || posting.employment === "employment_required") return false;
  try {
    return readGreenhouseForm(raw).questions.some((question) => question.name === "email");
  } catch {
    return false;
  }
}

function normalizeLabel(label: string) {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 300);
}

/** Answers belong to one employer: "Have you worked here before?" means something else at the next one. */
export function answerKey(board: string, label: string) {
  return `${board}|${normalizeLabel(label)}`;
}

/** Keeps an answer only if this question can still take it. */
export function validAnswer(question: FormQuestion, answer: unknown): string | string[] | undefined {
  const values = (Array.isArray(answer) ? answer : [answer]).filter((item): item is string => typeof item === "string" && item.trim() !== "");
  if (values.length === 0) return undefined;
  if (question.type === "select" || question.type === "multiselect") {
    const known = values.filter((value) => question.options.some((option) => option.label === value));
    if (known.length !== values.length) return undefined;
    return question.type === "select" ? known[0] : known;
  }
  return values[0].trim();
}

function yesNo(question: FormQuestion, yes: boolean) {
  const matches = question.options.filter((option) => (yes ? /^yes\b/i : /^no\b/i).test(option.label));
  return question.options.length === 2 && matches.length === 1 ? matches[0].label : undefined;
}

/** Fills a question only when the account states the answer outright. Everything else goes to the candidate. */
function profileAnswer(question: FormQuestion, profile: CandidateProfile): string | undefined {
  const [first, ...rest] = (profile.full_name ?? "").trim().split(/\s+/);
  if (question.name === "first_name") return first || undefined;
  if (question.name === "last_name") return rest.join(" ") || undefined;
  if (question.name === "email") return profile.email;
  if (question.name === "phone") return profile.phone ?? undefined;
  if (question.name === "resume") return profile.resume_path ? "resume" : undefined;
  const label = normalizeLabel(question.label);
  if (question.type === "text") {
    if (/^linkedin( profile)?( url)?$/.test(label)) return profile.linkedin_url ?? undefined;
    if (/^(preferred|chosen) (first )?name$/.test(label)) return first || undefined;
  }
  // Questions about other places ("the locations you selected") are not answered by US work status.
  if (question.type !== "select" || !profile.work_status || /selected|h 1b|outside/.test(label)) return undefined;
  if (/\b(require|need)\b.*\b(sponsor|sponsorship)\b/.test(label) && !/without/.test(label)) {
    if (profile.work_status === "authorized_needs_sponsorship" && !/\bfuture\b/.test(label)) return undefined;
    return yesNo(question, profile.work_status !== "authorized");
  }
  if (/\b(authori[sz]ed|eligible) to work\b/.test(label) && !/sponsor/.test(label)) return yesNo(question, profile.work_status !== "needs_sponsorship");
  return undefined;
}

function suggestionFor(question: FormQuestion, saved: SavedAnswers) {
  const suffix = `|${normalizeLabel(question.label)}`;
  for (const [key, answer] of Object.entries(saved)) {
    if (!key.endsWith(suffix)) continue;
    const valid = validAnswer(question, answer);
    if (valid !== undefined) return valid;
  }
  return undefined;
}

/** Splits an employer's form into fields BayTech can fill and required questions only the candidate can answer. */
export function planApplication(board: string, id: string, raw: unknown, profile: CandidateProfile): ApplicationPlan {
  const { questions, needsLocation } = readGreenhouseForm(raw);
  const saved = profile.saved_answers ?? {};
  const fields: FilledField[] = [];
  const open: OpenQuestion[] = [];
  for (const question of questions) {
    const key = answerKey(board, question.label);
    const value = profileAnswer(question, profile) ?? validAnswer(question, Object.hasOwn(saved, key) ? saved[key] : undefined);
    if (value !== undefined) fields.push({ name: question.name, label: question.label, type: question.type, value });
    else if (question.required) open.push({ ...question, key, suggestion: suggestionFor(question, saved) });
  }
  if (needsLocation && profile.location) fields.push({ name: "location", label: "Location", type: "location", value: profile.location });
  return { formUrl: greenhouseFormUrl(board, id), fields, open };
}

export type FormLookup = { status: "open"; form: unknown } | { status: "closed" } | { status: "unavailable" };

export async function fetchGreenhouseForm(board: string, id: string): Promise<FormLookup> {
  try {
    const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}?questions=true`, {
      headers: { Accept: "application/json" }, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
    });
    if (response.status === 404 || response.status === 410) return { status: "closed" };
    return response.ok ? { status: "open", form: await response.json() } : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
