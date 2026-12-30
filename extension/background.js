// Opens an employer's Greenhouse form, fills it, and submits it when the account page says so.
const FORM_URL = /^https:\/\/job-boards\.greenhouse\.io\/embed\/job_app\?for=[a-z0-9_-]+&token=\d+$/;
const CONFIRMATION_WAIT_MS = 210_000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loaded(tabId) {
  for (let tries = 0; tries < 60; tries += 1) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === "complete") return tab;
    await wait(500);
  }
  throw new Error("The form didn’t load.");
}

/** Runs one of form.js's functions in the employer's tab. */
async function inForm(tabId, name, argument = null) {
  const target = { tabId };
  await chrome.scripting.executeScript({ target, files: ["form.js"] });
  const [result] = await chrome.scripting.executeScript({ target, args: [name, argument], func: (key, value) => globalThis.baytechForm[key](value) });
  return result?.result;
}

async function fill({ url, fields, resume }, accountTab) {
  if (!FORM_URL.test(url ?? "") || !Array.isArray(fields)) return { ok: false, reason: "That application link isn’t supported." };
  const tab = await chrome.tabs.create({ url, active: true, openerTabId: accountTab });
  await chrome.storage.session.set({ [`form-${accountTab}`]: tab.id });
  try {
    await loaded(tab.id);
    return await inForm(tab.id, "fill", { fields, resume }) ?? { ok: false, reason: "The form didn’t respond." };
  } catch (error) {
    return { ok: false, reason: error.message || "The form couldn’t be filled." };
  }
}

async function submit(accountTab) {
  const key = `form-${accountTab}`;
  const tabId = (await chrome.storage.session.get(key))[key];
  if (!tabId) return { outcome: "not_sent", reason: "The form was closed." };
  await chrome.storage.session.remove(key);
  let pressed = false;
  try {
    pressed = await inForm(tabId, "submit");
  } catch {
    return { outcome: "unconfirmed" };
  }
  if (!pressed) return { outcome: "not_sent", reason: "The submit button wasn’t available." };
  const deadline = Date.now() + CONFIRMATION_WAIT_MS;
  while (Date.now() < deadline) {
    await wait(1_000);
    let state;
    try {
      state = await inForm(tabId, "state");
    } catch {
      // The page is between two loads, or the candidate closed the tab.
      if (!await chrome.tabs.get(tabId).catch(() => null)) return { outcome: "unconfirmed" };
      continue;
    }
    if (state?.confirmed) {
      await chrome.tabs.remove(tabId).catch(() => {});
      await chrome.tabs.update(accountTab, { active: true }).catch(() => {});
      return { outcome: "submitted" };
    }
    if (state?.invalid.length) return { outcome: "not_sent", reason: `The employer’s form needs another look at: ${state.invalid.join(", ")}. The tab is still open.` };
    // Anything else, such as a code sent by email or a captcha, is for the candidate to complete in the open tab.
  }
  return { outcome: "unconfirmed" };
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const accountTab = sender.tab?.id;
  if (sender.id !== chrome.runtime.id || accountTab === undefined) return;
  if (message.type === "ping") {
    respond({ version: chrome.runtime.getManifest().version });
    return;
  }
  const work = message.type === "fill" ? fill(message.payload ?? {}, accountTab) : submit(accountTab);
  const failed = message.type === "fill" ? { ok: false, reason: "The form couldn’t be opened." } : { outcome: "unconfirmed" };
  work.then(respond, () => respond(failed));
  return true;
});
