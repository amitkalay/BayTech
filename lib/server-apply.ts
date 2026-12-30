import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Browser, LaunchOptions, Page, Response } from "playwright-core";
import type { FilledField } from "./application-plan";

export type ServerResult = { outcome: "submitted" | "not_sent" | "unconfirmed"; reason?: string };
type FormState = { confirmed: boolean; invalid: string[]; needsCode: boolean; codeError: string; error: string };

export type ServerApplication = {
  formUrl: string;
  fields: FilledField[];
  resume: { name: string; type: string; base64: string };
  /** Records that the form is about to be sent. False means another run already took this role. */
  claim: () => Promise<boolean>;
  /** Asks the candidate for the code the employer emailed. Null means none arrived in time. */
  askForCode: (deadline: number, problem?: string) => Promise<string | null>;
  /** Epoch milliseconds by which everything must be finished. */
  deadline: number;
};

const MAX_CODE_TRIES = 3;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Flags that weaken web security. The bundled defaults include them, and filling a form doesn't need them. */
const unwanted = new Set(["--disable-web-security", "--allow-running-insecure-content"]);

async function serverlessBrowser(): Promise<LaunchOptions> {
  const { default: chromium } = await import("@sparticuz/chromium");
  chromium.setGraphicsMode = false;
  return { executablePath: await chromium.executablePath(), args: chromium.args.filter((flag) => !unwanted.has(flag)) };
}

/**
 * Submits one application from a browser on BayTech's server. The browser keeps its
 * standard headless identity: nothing here hides that it is automated, and a bot check
 * it doesn't pass ends the attempt.
 */
export async function sendApplication(application: ServerApplication, options?: LaunchOptions): Promise<ServerResult> {
  let browser: Browser | undefined;
  try {
    const { chromium } = await import("playwright-core");
    browser = await chromium.launch(options ?? await serverlessBrowser());
    return await send(await browser.newPage({ viewport: { width: 1280, height: 1600 } }), application);
  } finally {
    await browser?.close().catch(() => {});
  }
}

async function send(page: Page, { formUrl, fields, resume, claim, askForCode, deadline }: ServerApplication): Promise<ServerResult> {
  const script = await readFile(path.join(process.cwd(), "extension/form.js"), "utf8");
  // Evaluated again each time because a page load clears it. Defining it twice has no effect.
  const inForm = async <T>(name: string, argument: unknown = null): Promise<T> => {
    await page.evaluate(script);
    return page.evaluate(([key, value]) => (globalThis as unknown as { baytechForm: Record<string, (input: unknown) => unknown> }).baytechForm[key as string](value), [name, argument]) as Promise<T>;
  };

  const opened = await page.goto(formUrl, { waitUntil: "load", timeout: 45_000 }).catch(() => null);
  if (!opened) return { outcome: "not_sent", reason: "The employer’s form didn’t load." };
  if (opened.status() === 403 || opened.status() === 429) return { outcome: "not_sent", reason: "Greenhouse blocked BayTech’s server from opening this form. Apply from the posting instead." };
  // Greenhouse's page can crash if it is touched while its scripts are starting.
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  const filled = await inForm<{ ok: boolean; reason?: string }>("fill", { fields, resume });
  if (!filled.ok) return { outcome: "not_sent", reason: filled.reason?.replace("Finish these in the open tab", "BayTech couldn’t fill these") };
  if (!await claim()) return { outcome: "not_sent", reason: "This role was already being sent." };

  let reply: number | null = null;
  const listen = (response: Response) => {
    const request = response.request();
    if (request.method() === "POST" && new URL(response.url()).hostname === "boards.greenhouse.io") reply = response.status();
  };
  page.on("response", listen);

  /** Presses submit and waits for Greenhouse's answer. */
  const press = async (): Promise<ServerResult | FormState> => {
    reply = null;
    if (!await inForm<boolean>("submit")) return { outcome: "not_sent", reason: "The submit button wasn’t available." };
    let state: FormState | null = null;
    const end = Math.min(deadline, Date.now() + 45_000);
    while (Date.now() < end) {
      await wait(500);
      // Fails only while the page is moving to the confirmation.
      state = await inForm<FormState>("state").catch(() => null);
      if (state?.confirmed) return { outcome: "submitted" };
      // Checked by the form itself before anything was sent.
      if (reply === null && state?.invalid.length) return { outcome: "not_sent", reason: `The employer’s form needs another look at: ${state.invalid.join(", ")}.` };
      const refused = reply !== null && reply >= 400 && reply < 500;
      if (refused && state && (state.codeError || state.error || state.invalid.length || (state.needsCode && !state.codeError))) return state;
    }
    if (reply !== null && reply >= 400 && reply < 500) return { outcome: "not_sent", reason: "Greenhouse didn’t accept the application." };
    return { outcome: "unconfirmed" };
  };

  let result = await press();
  for (let tries = 0; !("outcome" in result) && result.needsCode && tries < MAX_CODE_TRIES; tries += 1) {
    // Leaves time to send the form after the code arrives.
    const code = await askForCode(deadline - 30_000, tries > 0 ? result.codeError || "That code didn’t work." : undefined);
    if (!code) return { outcome: "not_sent", reason: "Greenhouse emailed you a code, and it wasn’t entered in time. Try again when you can check your email." };
    await inForm("enterCode", code);
    result = await press();
  }
  if ("outcome" in result) return result;
  if (result.needsCode) return { outcome: "not_sent", reason: "Greenhouse didn’t accept the code." };
  if (result.invalid.length) return { outcome: "not_sent", reason: `The employer’s form needs another look at: ${result.invalid.join(", ")}.` };
  return { outcome: "not_sent", reason: `Greenhouse didn’t accept the application${result.error ? `: ${result.error}` : "."}` };
}

export async function checkBrowser() {
  const started = Date.now();
  const script = await readFile(path.join(process.cwd(), "extension/form.js"), "utf8");
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch(await serverlessBrowser());
  try {
    const launched = Date.now() - started;
    const page = await browser.newPage();
    const response = await page.goto("https://job-boards.greenhouse.io/embed/job_app?for=gusto&token=8244953", { waitUntil: "networkidle", timeout: 40_000 });
    await page.evaluate(script);
    return { version: browser.version(), launched, total: Date.now() - started, status: response?.status(), title: await page.title(), fields: await page.locator("form input").count() };
  } finally {
    await browser.close();
  }
}
