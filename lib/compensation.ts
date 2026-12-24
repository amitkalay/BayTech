export type EquityDisclosure = { text: string; source: string };

export function isBaseSalaryLabel(label?: string) {
  if (!label || /\b(?:total(?: cash| compensation| pay)?|ote|on[- ]target earnings)\b|\bbase(?: salary| pay)?\s*(?:\+|&|and)\s*(?:bonus|commission|equity)|\bincludes?\s+(?:base|bonus|commission)\b/i.test(label)) return false;
  return /\bbase (?:salary|pay|compensation|range)\b|^base[: ]*$/i.test(label);
}

const percentRange = String.raw`\d+(?:\.\d+)?\s*%?\s*(?:to|and|–|—|-)\s*\d+(?:\.\d+)?\s*%`;
const dollars = String.raw`\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*[kKmM]\b)?`;
const dollarRange = String.raw`(?:US)?\$${dollars}\s*(?:to|and|–|—|-)\s*(?:US)?\$?${dollars}(?![\d,.]*\d)`;
// "Salary and equity: $X–$Y" is a combined figure, so the label must stand alone.
const equityLabel = String.raw`(?<!(?:\+|&|/|\band|\bplus|\bor|\bincluding|\bwith|\bexcluding|\bnot including)\s*)\b(?:[Ee]quity|EQUITY|[Cc]ompany ownership)(?:\s+(?:[Cc]ompensation|[Gg]rant|[Pp]ackage|[Oo]ffer|[Aa]ward|[Vv]alue))?(?:\s+[Rr]ange)?`;
const equityRanges = [
  new RegExp(String.raw`${equityLabel}\s*(?::|–|—|-|\bof\b|\bis\b|\bfrom\b|\bbetween\b|\branges from\b)?\s*(${percentRange}|${dollarRange})(?!\s*(?:base|salary|OTE)\b)`),
  new RegExp(String.raw`(${percentRange})\s+(?:(?:in|of)\s+)?(?:company\s+)?equity\b`),
  new RegExp(String.raw`(${dollarRange})\s+(?:in|of|worth of)\s+(?:company\s+)?equity\b`),
];

export function isEquityRange(equity?: EquityDisclosure) {
  return Boolean(equity && /\d/.test(equity.text) && /[–—-]|\b(?:to|and)\b/.test(equity.text) && /[%$€£]/.test(equity.text));
}

// A published range says more than a bare "Equity offered".
export function preferEquityRange(...disclosures: (EquityDisclosure | undefined)[]) {
  return disclosures.find(isEquityRange) ?? disclosures.find(Boolean);
}

export function equityDisclosure(text: string, source: string): EquityDisclosure | undefined {
  for (const pattern of equityRanges) {
    const range = text.match(pattern)?.[1];
    if (range) return { text: range.trim(), source };
  }

  const offered = /\b(?:offers? equity|equity (?:is offered|is included|included in (?:the |our )?compensation)|eligible (?:for|to receive|to participate in) (?:[^.!?]{0,40}\s)?(?:equity|stock (?:options|grants)|restricted stock units))\b/i;
  const statement = text.split(/(?<=[.!?])\s+/).find((line) =>
    offered.test(line) && !/\b(?:no|not|never|may|might|excluding|without)\b/i.test(line) && !line.includes("?"),
  );
  if (statement) return { text: "Equity offered", source };
}

type AshbyComponent = {
  compensationType?: string;
  currencyCode?: string;
  interval?: string;
  minValue?: number | null;
  maxValue?: number | null;
};

function equityTerm({ compensationType, currencyCode, minValue: min, maxValue: max }: AshbyComponent) {
  if (typeof min !== "number" || typeof max !== "number" || !Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min || max <= 0) return "Equity offered";
  if (compensationType === "EquityPercentage") {
    if (max > 100) return "Equity offered";
    return min === max ? `${min}%` : `${min}%–${max}%`;
  }
  if (!currencyCode || !/^[A-Z]{3}$/.test(currencyCode)) return "Equity offered";
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: currencyCode, maximumFractionDigits: 0 });
  return min === max ? money.format(min) : `${money.format(min)}–${money.format(max)}`;
}

export function ashbyCompensation(value: unknown, source: string, observedAt: string) {
  if (!value || typeof value !== "object") return {};
  const compensation = value as {
    summaryComponents?: AshbyComponent[];
    compensationTiers?: { title?: string; components?: AshbyComponent[] }[];
  };
  const tiers = Array.isArray(compensation.compensationTiers) && compensation.compensationTiers.length
    ? compensation.compensationTiers
    : [{ components: compensation.summaryComponents }];
  const ranges = [];
  const equityTerms = new Set<string>();
  for (const tier of tiers) {
    if (!Array.isArray(tier?.components)) continue;
    const label = typeof tier.title === "string" ? tier.title.trim().slice(0, 100) : "";
    for (const component of tier.components) {
      if (!component) continue;
      const { minValue: min, maxValue: max } = component;
      const validRange = typeof min === "number" && typeof max === "number" && Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max >= min;
      if (component.compensationType === "Salary" && component.currencyCode === "USD" && component.interval === "1 YEAR" && validRange && min > 0) {
        ranges.push({ min, max, label: label ? `Base salary · ${label}` : "Base salary" });
      }
      if (component.compensationType?.startsWith("Equity")) {
        const term = equityTerm(component);
        equityTerms.add(label ? `${term} (${label})` : term);
      }
    }
  }
  return {
    pay: ranges.length ? { ranges, source, observedAt } : undefined,
    equity: equityTerms.size ? { text: [...equityTerms].join(" · "), source } : undefined,
  };
}
