import type { Job } from "./jobs";

export type Region = "bay" | "portland";

const bayCities = [
  { name: "San Francisco", pattern: /san francisco|\bsf,? ca\b/i, latitude: 37.7749, longitude: -122.4194 },
  { name: "South San Francisco", pattern: /south san francisco/i, latitude: 37.6547, longitude: -122.4077 },
  { name: "San Bruno", pattern: /san bruno/i, latitude: 37.6305, longitude: -122.4111 },
  { name: "Millbrae", pattern: /millbrae/i, latitude: 37.5985, longitude: -122.3872 },
  { name: "Burlingame", pattern: /burlingame/i, latitude: 37.5841, longitude: -122.3661 },
  { name: "San Mateo", pattern: /san mateo/i, latitude: 37.563, longitude: -122.3255 },
  { name: "Belmont", pattern: /belmont/i, latitude: 37.5202, longitude: -122.2758 },
  { name: "San Carlos", pattern: /san carlos/i, latitude: 37.5072, longitude: -122.2605 },
  { name: "Redwood City", pattern: /redwood city/i, latitude: 37.4852, longitude: -122.2364 },
  { name: "Menlo Park", pattern: /menlo park/i, latitude: 37.453, longitude: -122.1817 },
  { name: "Palo Alto", pattern: /palo alto/i, latitude: 37.4419, longitude: -122.143 },
  { name: "Mountain View", pattern: /mountain view/i, latitude: 37.3861, longitude: -122.0839 },
];

const portlandCities = [
  { name: "Portland", pattern: /\bportland\b(?![ ,]+(?:maine|me)\b)/i, latitude: 45.52, longitude: -122.68 },
  { name: "Beaverton", pattern: /\bbeaverton\b/i, latitude: 45.49, longitude: -122.8 },
  { name: "Camas", pattern: /\bcamas\b/i, latitude: 45.59, longitude: -122.4 },
  { name: "Hillsboro", pattern: /\bhillsboro\b(?![ ,]+(?:texas|tx)\b)/i, latitude: 45.52, longitude: -122.99 },
  { name: "Lake Oswego", pattern: /\blake oswego\b/i, latitude: 45.42, longitude: -122.67 },
  { name: "Salem", pattern: /\bsalem,? +(?:oregon|or)\b/i, latitude: 44.94, longitude: -123.04 },
  { name: "Tigard", pattern: /\btigard\b/i, latitude: 45.43, longitude: -122.77 },
  { name: "Tualatin", pattern: /\btualatin\b/i, latitude: 45.38, longitude: -122.76 },
  { name: "Vancouver, WA", pattern: /\bvancouver,? +(?:washington|wa)\b/i, latitude: 45.64, longitude: -122.66 },
  { name: "Wilsonville", pattern: /\bwilsonville\b/i, latitude: 45.3, longitude: -122.77 },
];

export const regions = {
  bay: { name: "Bay Area", center: [37.61, -122.28] as [number, number], cities: bayCities },
  portland: { name: "Portland", center: [45.38, -122.72] as [number, number], cities: portlandCities },
};

const cities = [
  ...bayCities.map((city) => ({ ...city, region: "bay" as const })),
  ...portlandCities.map((city) => ({ ...city, region: "portland" as const })),
];

export function requestedRegion(value: string | null): Region {
  return value === "portland" ? "portland" : "bay";
}

export function roleCategory(title: string): Job["category"] | null {
  const value = title.toLowerCase();
  if (/forward[- ]deployed|\bfde\b/.test(value)) {
    if (/program|partnership|\bpartner\b|sales|account|\bmanager\b|\bdirector\b|\bhead\b/.test(value)) return null;
    return "Forward deployed";
  }
  if (/technical program manager|engineering program manager|\bprogram lead\b|project manager|software engineering manager|\bmanager, software engineering\b|director.*software engineering|head of.*engineering/.test(value)) return null;
  if (/software|\bswe\b|frontend|front.end|backend|back.end|full.stack|platform engineer|infrastructure engineer|product engineer|machine learning engineer|ml engineer|ai engineer|application engineer|site reliability|devops engineer|mobile engineer|ios engineer|android engineer|security engineer/.test(value)) return "Software engineering";
  return null;
}

export function localCity(location: string, region?: Region) {
  const matches = region ? cities.filter((city) => city.region === region) : cities;
  return matches.find((city) => city.name === location) ??
    matches.find((city) => city.name === "South San Francisco" && city.pattern.test(location)) ??
    matches.find((city) => city.pattern.test(location));
}

/** Every city in the region that the location names, for postings open in several offices. */
export function localCities(location: string, region: Region) {
  const south = /south san francisco/gi;
  const rest = location.replace(south, "");
  return cities.filter((city) => city.region === region &&
    city.pattern.test(city.name === "South San Francisco" ? location : rest));
}

export function workModeFor(region: Region, remote: boolean): Job["workMode"] {
  if (remote) return "Remote option listed";
  return region === "bay" ? "Bay Area office" : "Portland office";
}

export function isExplicitlyRemote(workplaceType?: string, isRemote?: boolean, location?: string, title?: string) {
  if (isRemote === true || /remote/i.test(workplaceType ?? "")) return true;
  // Career boards usually omit work mode when a local office is the job location.
  // Exclude listings that explicitly call the role remote, even if they mention a local city.
  if (/\b(?:remote|anywhere)\b/i.test(`${location ?? ""} ${title ?? ""}`)) return true;
  return !localCity(location ?? "");
}
