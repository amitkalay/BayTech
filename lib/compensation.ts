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
