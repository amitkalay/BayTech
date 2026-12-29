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

export const engineeringCategories = ["Software engineering", "Forward deployed"] as const;
export const otherCategories = [
  "Engineering management",
  "Other engineering, IT & security",
  "Data & research",
  "Product management",
  "Design",
  "Sales & partnerships",
  "Marketing & communications",
  "Customer success & support",
  "HR & recruiting",
  "Finance & accounting",
  "Legal, policy & compliance",
  "Programs, operations & other",
] as const;
export type EngineeringCategory = (typeof engineeringCategories)[number];
export type RoleCategory = EngineeringCategory | (typeof otherCategories)[number];

export function isEngineeringCategory(value: unknown): value is EngineeringCategory {
  return (engineeringCategories as readonly unknown[]).includes(value);
}

function engineeringCategory(value: string): EngineeringCategory | null {
  if (/forward[- ]deployed|\bfde\b/.test(value)) {
    if (/program|partnership|\bpartner\b|sales|account|\bmanager\b|\bdirector\b|\bhead\b/.test(value)) return null;
    return "Forward deployed";
  }
  if (/technical program manager|engineering program manager|\bprogram lead\b|project manager|software engineering manager|\bmanager, software engineering\b|director.*software engineering|head of.*engineering/.test(value)) return null;
  if (/software|\bswe\b|frontend|front.end|backend|back.end|full.stack|platform engineer|infrastructure engineer|product engineer|machine learning engineer|ml engineer|ai engineer|application engineer|site reliability|devops engineer|mobile engineer|ios engineer|android engineer|security engineer/.test(value)) return "Software engineering";
  return null;
}

// Talent pools are not openings.
const talentPool = /expression of interest|general (?:application|interest)|future (?:opportunit|opening)|talent (?:community|network|pool)|join our talent|don.t see/;

// The first match wins, so a job function that borrows another team's name
// ("Recruiter, Sales", "Product Marketing Manager") comes before that team.
const titleRules: [RoleCategory, RegExp][] = [
  ["HR & recruiting", /recruiter|recruiting|\bsourcer\b/],
  ["Product management", /product (?:manager|management|lead|owner)\b|(?:head|director|vp|vice president),? (?:of )?product\b(?! (?:design|marketing))/],
  ["Legal, policy & compliance", /counsel\b|\blegal\b|attorney|paralegal|contracts? (?:manager|negotiator)|policy design/],
  ["Programs, operations & other", /technical program manag|\btpm\b/],
  ["Engineering management", /engineering manager|\btlm\b|tech(?:nical)? lead\b|\bmanager,? (?:[ivx]+,? )?(?:of )?(?:software |data |platform )?engineering\b|(?:director|head|vp|vice president),? (?:of )?(?:\w+ ){0,2}engineering\b/],
  ["Data & research", /data scien(?:ce|tist)|(?:data|analytics) engineer\b/],
  ["HR & recruiting", /talent (?:acquisition|partner|coordinator)|\bhr\b|\bhris\b|\bhrbp\b|human resources|people (?:partner|operations|ops|programs|services|business|systems|analytics)|\bcompensation\b|\bbenefits\b|total rewards/],
  ["Programs, operations & other", /executive assistant|administrative (?:business partner|assistant)|chief of staff/],
  ["Design", /\bdesigner\b|(?:product|brand|visual|content|graphic|motion|interaction|web) design\b|\bof design\b|design (?:manager|lead|director|systems?)\b|(?<!(?:chip|physical|mechanical|electrical|hardware) )design engineer|art director|\bux\b|user experience|user research/],
  ["Marketing & communications", /marketing|communications|\bbrand\b|copywriter|social media|public relations|analyst relations|developer (?:relations|advocate)|\bevents\b|demand generation|\bcampaign\b|editorial|\bcreative\b/],
  ["Legal, policy & compliance", /\bpolicy\b|compliance|government (?:affairs|relations)|public affairs|\bgrc\b/],
  ["Sales & partnerships", /account (?:executive|manager|director)|\bsales\b|business development|partnerships?\b|partner (?:manager|development|lead|success|enablement)|client (?:partner|account)|\b[sb]dr\b|solutions? (?:architect|engineer|consultant)|applied ai architect|ai outcomes|\bgtm\b|go-to-market|deal desk|revenue operations|\bchannel\b/],
  ["Customer success & support", /customer (?:success|support|experience|care|service|operations)|technical account\b|support (?:engineer|specialist|manager|associate|analyst|operations)|implementation (?:manager|specialist|consultant)|professional services/],
  ["Finance & accounting", /financ|account(?:ing|ant)\b|controller|\btax\b|treasury|payroll|\bfp&a\b|\baudit|procurement|investor relations|corporate development|accounts (?:payable|receivable)/],
  ["Data & research", /data analy|analytics|research|\bscientist\b|\bchemist\b|machine learning|\bphd\b|\bstatistician\b|data \w+ engineer/],
  ["Programs, operations & other", /(?:program|project) (?:manager|management)/],
  ["Software engineering", /member of technical staff/],
  ["Other engineering, IT & security", /hardware|electrical|mechanical|firmware|silicon|\basic\b|robotic|technician|\bit\b|\bsecurity\b|\bengineer\b/],
];

const departmentRules: [RoleCategory, RegExp][] = [
  ["HR & recruiting", /people|recruit|talent|\bhr\b|human resources/],
  ["Legal, policy & compliance", /legal|policy|compliance/],
  ["Marketing & communications", /marketing|communications|creative/],
  ["Customer success & support", /customer|\bsupport\b(?!, & operations)/],
  ["Sales & partnerships", /sales|revenue|\bgtm\b|partner|business development/],
  ["Finance & accounting", /financ|accounting|controller|\btax\b/],
  ["Data & research", /data science|analytics|research/],
  ["Other engineering, IT & security", /hardware|security|information technology|\bit\b/],
  ["Product management", /product management(?!, support)/],
  ["Design", /\bdesign\b(?! - product)/],
];

/** Sorts a posting by its title, then by the employer's department. Returns null for talent pools. */
export function roleCategory(title: string, department = ""): RoleCategory | null {
  const value = title.toLowerCase();
  // "Full Stack" analytics and "Spend Software" counsel are not engineering roles.
  const engineering = /\b(?:counsel|analyst|analytics manager)\b/.test(value) ? null : engineeringCategory(value);
  if (engineering) return engineering;
  if (!value.trim() || talentPool.test(value)) return null;
  const team = department.toLowerCase().replace(/\[inactive\][^,]*/g, "");
  return titleRules.find(([, pattern]) => pattern.test(value))?.[0] ??
    departmentRules.find(([, pattern]) => pattern.test(team))?.[0] ??
    "Programs, operations & other";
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
