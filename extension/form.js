// Fills a Greenhouse application form. Injected only into tabs the extension opened, and used by lib/server-apply.ts.
globalThis.baytechForm ??= (() => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const tidy = (value) => (value ?? "").replace(/\s+/g, " ").replace(/\*\s*$/, "").trim();
  const byId = (id) => document.getElementById(id);

  async function until(check, timeout = 4_000) {
    const end = Date.now() + timeout;
    for (;;) {
      const value = check();
      if (value || Date.now() > end) return value;
      await wait(100);
    }
  }

  function type(input, value) {
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    input.focus();
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const listbox = (input) => byId(input.getAttribute("aria-controls") || `react-select-${input.id}-listbox`);
  const options = (input) => [...(listbox(input)?.querySelectorAll("[role=option]") ?? [])];
  const chosen = (input) => [...(input.closest(".select__control")?.querySelectorAll(".select__single-value, .select__multi-value__label") ?? [])].map((item) => tidy(item.textContent));

  const expanded = (input) => input.getAttribute("aria-expanded") === "true";

  /** Greenhouse's menus open and close when the mouse button is released on them. */
  async function toggle(input, open) {
    if (expanded(input) === open) return true;
    (input.closest(".select__control") ?? input).dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, button: 0 }));
    return until(() => expanded(input) === open, 700);
  }

  /** Picks an option from one of Greenhouse's searchable menus. */
  async function pick(input, search, match, timeout = 4_000) {
    input.focus();
    if (!await toggle(input, true)) return false;
    type(input, search);
    const option = await until(() => options(input).find((item) => match(tidy(item.textContent))), timeout);
    if (!option) {
      type(input, "");
      await toggle(input, false);
      return false;
    }
    option.click();
    return Boolean(await until(() => chosen(input).length > 0, 1_500));
  }

  /** Resolves once the page has gone a second without loading anything new. */
  async function settled() {
    const count = () => performance.getEntriesByType("resource").length;
    for (let seen = -1, tries = 0; seen !== count() && tries < 15; tries += 1) {
      seen = count();
      await wait(1_000);
    }
  }

  /**
   * The form clears whatever was entered before its scripts start, and touching a menu while they
   * start can crash the page. So let it settle, then wait until a menu responds.
   */
  async function interactive() {
    await settled();
    const menu = document.querySelector("form input[role=combobox]");
    if (!menu) {
      await wait(3_000);
      return true;
    }
    for (let tries = 0; tries < 20; tries += 1) {
      if (await toggle(menu, true)) return toggle(menu, false);
    }
    return false;
  }

  async function fillOne({ name, type: kind, value }, resume) {
    if (kind === "file") {
      const input = byId(name);
      if (!(input instanceof HTMLInputElement) || !resume) return false;
      const bytes = Uint8Array.from(atob(resume.base64), (character) => character.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], resume.name, { type: resume.type }));
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      // Greenhouse swaps the picker for the file's name once it has the file.
      return Boolean(await until(() => document.body.innerText.includes(resume.name), 20_000));
    }
    if (kind === "location") {
      const input = byId("candidate-location");
      if (!input) return true;
      const city = value.split(",")[0].trim().toLowerCase();
      return Boolean(await pick(input, value, (text) => text.toLowerCase().startsWith(city), 8_000));
    }
    const boxes = [...document.querySelectorAll("input[type=checkbox], input[type=radio]")].filter((box) => box.name === name || box.name === `${name}[]`);
    if (boxes.length) {
      const wanted = [value].flat();
      for (const box of boxes) {
        const label = tidy(document.querySelector(`label[for="${CSS.escape(box.id)}"]`)?.textContent);
        if (wanted.includes(label) !== box.checked) box.click();
      }
      return boxes.filter((box) => box.checked).length === wanted.length;
    }
    const input = byId(name) ?? byId(`${name}[]`);
    if (!input) return false;
    if (input.getAttribute("role") === "combobox") {
      for (const wanted of [value].flat()) {
        if (!await pick(input, wanted, (text) => text === tidy(wanted))) return false;
      }
      return true;
    }
    type(input, [value].flat()[0]);
    input.blur();
    return true;
  }

  async function fillPhoneCountry(phone) {
    const input = byId("country");
    if (!input || input.getAttribute("role") !== "combobox" || chosen(input).length) return;
    const digits = phone.replace(/\D/g, "");
    const international = phone.trim().startsWith("+");
    // US numbers are often written without a country code.
    if (!international || digits.startsWith("1")) await pick(input, "United States", (text) => /^United States \+1$/.test(text));
    else {
      for (const length of [3, 2, 1]) {
        const code = `+${digits.slice(0, length)}`;
        if (await pick(input, code, (text) => text.endsWith(` ${code}`), 800)) return;
      }
    }
  }

  const labelOf = (field) => {
    const ids = (field.getAttribute("aria-labelledby") ?? "").split(" ").filter(Boolean);
    return tidy(ids.map((id) => byId(id)?.textContent).join(" ") || document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.textContent
      || field.closest("fieldset")?.querySelector("legend")?.textContent || field.id).slice(0, 80);
  };

  function emptyRequired() {
    const labels = [...document.querySelectorAll("form [aria-required=true]")].filter((field) => {
      if (field.getAttribute("role") === "combobox") return chosen(field).length === 0;
      if (field.matches("input, textarea")) return !field.value.trim();
      return field.matches("fieldset") && !field.querySelector("input:checked");
    }).map(labelOf);
    return [...new Set(labels)];
  }

  async function fill({ fields, resume }) {
    if (!await until(() => byId("first_name"), 15_000)) return { ok: false, reason: "This role may have closed: its form didn’t appear." };
    if (!await interactive()) return { ok: false, reason: "The form didn’t finish loading." };
    const failed = [];
    for (const field of fields) {
      if (field.name === "phone") await fillPhoneCountry(field.value);
      if (!await fillOne(field, resume)) failed.push(field.label.slice(0, 80));
    }
    await wait(300);
    const left = [...new Set([...failed, ...emptyRequired()])];
    return left.length ? { ok: false, reason: `Finish these in the open tab: ${left.join(", ")}.` } : { ok: true };
  }

  function submit() {
    const button = document.querySelector("form button[type=submit]");
    if (!button || button.disabled) return false;
    button.click();
    return true;
  }

  function state() {
    return {
      confirmed: /\/confirmation\b/.test(location.pathname),
      invalid: [...new Set([...document.querySelectorAll("form [aria-invalid=true]")].filter((field) => !/security/i.test(field.id)).map(labelOf))],
      needsCode: Boolean(byId("security-input-0")),
      codeError: tidy(byId("email-verification-error")?.textContent),
      error: tidy(byId("submit-error")?.textContent),
    };
  }

  /** Enters the code Greenhouse emailed to the candidate. Used by BayTech's server, not the extension. */
  function enterCode(code) {
    [...code].forEach((character, index) => {
      const input = byId(`security-input-${index}`);
      if (input) type(input, character);
    });
  }

  return { fill, submit, state, enterCode };
})();
