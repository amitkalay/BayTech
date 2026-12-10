export type EquityDisclosure = { text: string; source: string };

export function isBaseSalaryLabel(label?: string) {
  if (!label || /\b(?:total(?: cash| compensation| pay)?|ote|on[- ]target earnings)\b|\bbase(?: salary| pay)?\s*(?:\+|&|and)\s*(?:bonus|commission|equity)|\bincludes?\s+(?:base|bonus|commission)\b/i.test(label)) return false;
  return /\bbase (?:salary|pay|compensation|range)\b|^base[: ]*$/i.test(label);
}

export function equityDisclosure(text: string, source: string): EquityDisclosure | undefined {
  const range = text.match(/\b(?:equity(?: grant| range)?|company ownership)\s*:\s*(\d+(?:\.\d+)?%?\s*(?:to|–|—|-)\s*\d+(?:\.\d+)?%)/i)?.[1];
  if (range) return { text: range.trim(), source };

  const offered = /\b(?:offers? equity|equity (?:is offered|is included|included in (?:the |our )?compensation)|eligible (?:for|to receive) (?:an? )?(?:equity|stock (?:options|grants)|restricted stock units))\b/i;
  const statement = text.split(/(?<=[.!?])\s+/).find((line) =>
    offered.test(line) && !/\b(?:no|not|never|may|might|excluding|without)\b/i.test(line) && !line.includes("?"),
  );
  if (statement) return { text: "Equity offered · grant size undisclosed", source };
}

type AshbyComponent = {
  compensationType?: string;
  currencyCode?: string;
  interval?: string;
  minValue?: number | null;
  maxValue?: number | null;
};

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
      if (component.compensationType === "EquityPercentage") {
        const term = validRange && max > 0 && max <= 100
          ? min === max ? `${min}%` : `${min}%–${max}%`
          : "Equity offered · grant size undisclosed";
        equityTerms.add(label ? `${term} (${label})` : term);
      }
    }
  }
  return {
    pay: ranges.length ? { ranges, source, observedAt } : undefined,
    equity: equityTerms.size ? { text: [...equityTerms].join(" · "), source } : undefined,
  };
}
