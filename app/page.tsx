"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Clock3,
  List,
  Map,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import CompanyMark from "@/components/company-mark";
import MapLoader from "@/components/map-loader";
import RoleCompensation from "@/components/role-compensation";
import type { Job, JobsResponse } from "@/lib/jobs";
import { engineeringCategories, otherCategories, regions, requestedRegion, workModeFor, type Region, type RoleCategory } from "@/lib/job-rules";
import { jobPlaces, matchesCity, matchesPostingEvidence, postingDetails, postingLocation, type SalaryFilter, type SponsorshipFilter } from "@/lib/job-view";

type RoleFilter = "all" | RoleCategory;
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const salaryChoices = [100_000, 150_000, 200_000, 250_000, 300_000];
const researchUrl = "https://tech-job-hunt.ryankuck.chatgpt.site/research-snapshot/";
const skillCatalog = [
  ["TypeScript", /\btypescript\b/i], ["JavaScript", /\bjavascript\b/i], ["React", /\breact(?:\.js)?\b/i],
  ["Next.js", /\bnext\.?js\b/i], ["Python", /\bpython\b/i], ["Rust", /\brust\b/i], ["Java", /\bjava\b/i],
  ["Kotlin", /\bkotlin\b/i], ["Swift", /\bswift\b/i], ["C++", /\bc\+\+\b/i], ["Node.js", /\bnode\.?js\b/i],
  ["AWS", /\baws\b/i], ["GCP", /\bgcp\b/i], ["Kubernetes", /\bkubernetes\b/i], ["Docker", /\bdocker\b/i],
  ["Terraform", /\bterraform\b/i], ["SQL", /\bsql\b/i], ["PostgreSQL", /\bpostgres(?:ql)?\b/i],
  ["GraphQL", /\bgraphql\b/i], ["Machine learning", /\bmachine learning\b|\bml\b/i], ["LLMs", /\bllms?\b/i],
] as const;

function timeAgo(value?: string) {
  if (!value) return "Date unlisted";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "Date unlisted";
  const days = Math.floor((Date.now() - date.valueOf()) / 86_400_000);
  if (days <= 0) return "Listed today";
  if (days === 1) return "Listed yesterday";
  if (days < 8) return `${days} days ago`;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

function roleHref(job: Job) {
  return `/role?id=${encodeURIComponent(job.sourceId ?? job.id)}${job.region === "portland" ? "&region=portland" : ""}`;
}

function topSkills(job: Job) {
  const title = `${job.title} ${job.department ?? ""}`;
  const details = `${job.employerExcerpt ?? ""} ${job.description ?? ""}`;
  return skillCatalog.flatMap(([label, pattern], order) => {
    const titleMatch = title.search(pattern);
    const detailMatch = details.search(pattern);
    if (titleMatch < 0 && detailMatch < 0) return [];
    return [{ label, rank: titleMatch >= 0 ? titleMatch : 10_000 + detailMatch, order }];
  }).sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, 3).map(({ label }) => label);
}

function ResearchDetails({ research }: { research: NonNullable<Job["research"]> }) {
  const interview = research.interview;
  const scope = interview?.scope === "role" ? "Role interview" : interview?.scope === "company" ? "Company hiring guide" : "Application guidance";
  return (
    <details className="job-research" onClick={(event) => event.stopPropagation()}>
      <summary>Role research</summary>
      {research.address && <p><strong>Office address.</strong> <a href={research.addressSource} target="_blank" rel="noreferrer">{research.address}</a></p>}
      {research.responsibility && <p><strong>What you’d do.</strong> {research.responsibility} <a href={research.listingSource} target="_blank" rel="noreferrer">Posting source</a></p>}
      {interview && <p><strong>{scope}.</strong> {interview.summary}{interview.rounds && <> Published rounds: {interview.rounds}.</>}{interview.ai && <> AI guidance: {interview.ai}</>} <a href={interview.source} target="_blank" rel="noreferrer">Interview source</a></p>}
      {research.prep && <p><strong>Practice prompt.</strong> {research.prep}</p>}
      {research.signals?.map((signal) => (
        <p key={`${signal.topic}:${signal.source}:${signal.scope}`}><strong>{signal.topic} ({signal.scope}).</strong> {signal.detail} <a href={signal.source} target="_blank" rel="noreferrer">Source</a></p>
      ))}
      <p><a href={researchUrl} target="_blank" rel="noreferrer">Tech Job Hunt research</a> · Reviewed {dateLabel.format(new Date(research.reviewedAt))}</p>
    </details>
  );
}

function JobCard({ job, active }: { job: Job; active: boolean }) {
  const router = useRouter();
  const { description, salary, sponsorship } = postingDetails(job);
  const skills = topSkills(job);
  const href = roleHref(job);
  return (
    <article
      id={`job-${encodeURIComponent(job.id)}`}
      className={`job-card ${active ? "job-card-active" : ""}`}
      onClick={() => router.push(href)}
    >
      <CompanyMark job={job} />
      <div className="job-card-body">
        <div className="company-line">
          <span>{job.company}</span>
          <span className="posted-time"><Clock3 size={12} strokeWidth={1.8} />{job.checkedAt ? `Snapshot · ${dateLabel.format(new Date(job.checkedAt))}` : timeAgo(job.postedAt)}</span>
        </div>
        <h3>{job.title}</h3>
        <RoleCompensation job={job} />
        <div className="job-meta">
          <span><MapPin size={13} />{job.city}</span>
          <span className="meta-divider" />
          <span>{job.workMode}</span>
          {job.department && <><span className="meta-divider" /><span className="department-label">{job.department}</span></>}
        </div>
        {(salary || description || sponsorship) && <details className="job-research" onClick={(event) => event.stopPropagation()}>
          <summary>Posting details{salary && " · Salary published"}{sponsorship && ` · Sponsorship ${sponsorship.status}`}</summary>
          {salary && <p><strong>Published salary.</strong> {salary.text} <a href={salary.source} target="_blank" rel="noreferrer">Salary source</a> · Observed {dateLabel.format(new Date(salary.observedAt))}</p>}
          {description && <p><strong>{job.source === "snapshot" ? "Posting summary." : "Role description."}</strong> {description.text} <a href={description.source} target="_blank" rel="noreferrer">Job description</a></p>}
          <p><strong>Visa sponsorship.</strong> {sponsorship ? <>{sponsorship.text} <a href={job.applyUrl} target="_blank" rel="noreferrer">Employer posting</a></> : "Unknown"}</p>
        </details>}
        {job.research && <ResearchDetails research={job.research} />}
        <div className="job-card-footer">
          {skills.length > 0 && <div className="job-skills" aria-label={`Top skills: ${skills.join(", ")}`}>{skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
          <Link href={href} onClick={(event) => event.stopPropagation()} className="apply-link">
            Role details <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function JobSkeleton() {
  return <div className="job-skeleton"><span /><div><i /><i /><i /></div></div>;
}

export default function Home() {
  return <Suspense fallback={<HomeResults region="bay" />}><RegionResults /></Suspense>;
}

function RegionResults() {
  const region = requestedRegion(useSearchParams().get("region"));
  return <HomeResults key={region} region={region} />;
}

function HomeResults({ region }: { region: Region }) {
  const area = regions[region].name;
  const allCities = `All ${area}`;
  const officeMode = workModeFor(region, false);
  const cityOptions = [allCities, ...regions[region].cities.map(({ name }) => name)];
  const [data, setData] = useState<JobsResponse | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [city, setCity] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<string | null>(null);
  const [workMode, setWorkMode] = useState<Job["workMode"]>(officeMode);
  const [salary, setSalary] = useState<SalaryFilter>("any");
  const [sponsorship, setSponsorship] = useState<SponsorshipFilter>("any");
  const [sortRecent, setSortRecent] = useState(true);
  const [view, setView] = useState<"list" | "map">("list");
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(48);
  const mapSelection = useRef<string | null>(null);

  useEffect(() => {
    if (view !== "list" || !mapSelection.current) return;
    document.getElementById(`job-${encodeURIComponent(mapSelection.current)}`)?.focus();
    mapSelection.current = null;
  }, [view]);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/jobs?region=${region}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Jobs endpoint unavailable");
        return response.json() as Promise<JobsResponse>;
      })
      .then((result) => { if (mounted) setData(result); })
      .catch(() => { if (mounted) setLoadError(true); });
    return () => { mounted = false; };
  }, [region]);

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = (data?.jobs ?? []).filter((job) => {
      const matchesRole = role === "all" || job.category === role;
      const matchesQuery = !query || `${job.title} ${job.category} ${job.company} ${job.city} ${job.department ?? ""} ${postingLocation(job)} ${job.description ?? ""} ${job.research?.responsibility ?? ""}`.toLowerCase().includes(query);
      return job.workMode === workMode && matchesRole && matchesCity(job, city) && matchesQuery && matchesPostingEvidence(job, salary, sponsorship);
    });
    return filtered.sort((a, b) => sortRecent
      ? (Date.parse(b.postedAt ?? b.checkedAt ?? "") || 0) - (Date.parse(a.postedAt ?? a.checkedAt ?? "") || 0)
      : a.company.localeCompare(b.company));
  }, [data, search, role, city, salary, sponsorship, workMode, sortRecent]);

  const visibleJobs = filteredJobs.slice(0, visibleCount);
  const jobFromMap = selectedJob && filteredJobs.find((job) => job.id === selectedJob);
  if (jobFromMap && !visibleJobs.includes(jobFromMap)) visibleJobs.unshift(jobFromMap);

  // Count roles in the chosen work location, which is what picking a role type will show.
  const locationJobs = data?.jobs.filter((job) => job.workMode === workMode) ?? [];
  const roleOption = (category: RoleCategory) => {
    const count = locationJobs.filter((job) => job.category === category).length;
    return <option key={category} value={category}>{category} ({data ? count : "—"})</option>;
  };
  const sponsorshipAvailable = data?.jobs.filter((job) => job.sponsorship?.status === "available").length ?? 0;
  const sponsorshipUnavailable = data?.jobs.filter((job) => job.sponsorship?.status === "unavailable").length ?? 0;
  const selectedCityLabel = city ?? allCities;
  const activeFilterCount = Number(role !== "all") + Number(workMode !== officeMode) + Number(salary !== "any") + Number(sponsorship !== "any");
  const regionLabel = region === "portland" ? "Portland area" : "Bay Area";
  const heroRegion = region === "portland" ? "Portland" : "Bay Area";

  function chooseCity(value: string) {
    const nextCity = value === allCities ? null : value;
    setCity(nextCity);
    setCityMenuOpen(false);
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <a href="#top" className="brand" aria-label="Baytech home">
          <span className="brand-icon"><span /><span /><span /><span /></span>
          <span className="brand-word">baytech<span className="brand-dot">.</span></span>
          <span className="brand-divider" />
          <span className="brand-descriptor">TECH ROLES, MAPPED</span>
        </a>
        <div className="header-right">
          <span className="live-indicator"><i /> Live company listings</span>
          <Link href="/account" className="header-account"><UserRound size={14} /> Account</Link>
        </div>
      </header>

      <section className="intro" id="top">
        <div className="hero-signal" aria-hidden="true"><span /><span /><i /><i /></div>
        <div className="eyebrow"><Sparkles size={13} /> Employer-direct · Curated daily</div>
        <div className="intro-row">
          <div>
            <h1>The best {heroRegion}<br /><span>tech jobs</span></h1>
            <p className="intro-copy">Verified openings, employer-published pay, and a clear view of where the work actually happens.</p>
          </div>
          <div className="intro-note"><strong>{data ? data.jobs.length.toLocaleString() : "—"}</strong><span>current opportunities<br />across {regionLabel}</span></div>
        </div>
        <div className="search-bar">
          <Search size={18} strokeWidth={1.8} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Title, company, or skill" aria-label="Search by title, company, or skill" />
          {search && <button className="clear-search" type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}
          <div className="search-separator" />
          <div className="city-select-wrap">
            <button className="city-select" type="button" onClick={() => setCityMenuOpen((open) => !open)} aria-expanded={cityMenuOpen}>
              <MapPin size={16} /> <span>{selectedCityLabel}</span> <ChevronDown size={15} />
            </button>
            {cityMenuOpen && <div className="city-menu">{cityOptions.map((option) => <button key={option} type="button" aria-pressed={selectedCityLabel === option} onClick={() => chooseCity(option)}>{option}{selectedCityLabel === option && <Check size={14} />}</button>)}</div>}
          </div>
          <button className="search-action" type="button" onClick={() => { setView("list"); document.querySelector(".discovery")?.scrollIntoView({ behavior: "smooth" }); }} aria-label="Explore matching jobs"><span>Explore jobs</span><ArrowRight size={17} /></button>
        </div>
        <div className="intro-underbar"><span><Check size={13} /> Employer career pages only</span><span><Clock3 size={13} /> Refreshed every 6 hours</span><span><BriefcaseBusiness size={13} /> Real offices. No reposts.</span></div>
      </section>

      <section className="discovery" aria-label="Job listings and map">
        <div className="results-panel">
          <div className="results-topline">
            <div><span className="section-kicker">THE LIVE INDEX</span><h2>{view === "list" ? "Choose with context" : "The commute, visible"}<span className="title-period">.</span></h2></div>
            {workMode === officeMode && (
              <button className="results-view-button" type="button" onClick={() => setView(view === "list" ? "map" : "list")}>
                {view === "list" ? <><Map size={16} aria-hidden="true" />See map</> : <><List size={16} aria-hidden="true" />See list</>}
                </button>
              )}
            </div>
            {filtersOpen && <div className="posting-filters">
              <label>Role type
                <select value={role} onChange={(event) => setRole(event.target.value as RoleFilter)}>
                  <option value="all">All roles ({data ? locationJobs.length : "—"})</option>
                  <optgroup label="Engineering">{engineeringCategories.map(roleOption)}</optgroup>
                  <optgroup label="Other tech roles">{otherCategories.map(roleOption)}</optgroup>
                </select>
              </label>
              <label>Work location
                <select value={workMode} onChange={(event) => {
                  const nextWorkMode = event.target.value === "Remote option listed" ? "Remote option listed" : officeMode;
                  setWorkMode(nextWorkMode);
                  if (nextWorkMode === "Remote option listed") setView("list");
                  chooseCity(allCities);
                }}>
                  <option>{officeMode}</option>
                  <option>Remote option listed</option>
                </select>
              </label>
              <label>Annual salary
                <select value={salary} onChange={(event) => {
                  const value = event.target.value;
                  setSalary(value === "any" || value === "posted" ? value : Number(value));
                }}>
                  <option value="any">Any salary</option>
                  <option value="posted">Posted USD range</option>
                  {salaryChoices.map((amount) => <option key={amount} value={amount}>${amount / 1_000}k+ minimum</option>)}
                </select>
              </label>
              <label>Visa sponsorship
                <select value={sponsorship} onChange={(event) => setSponsorship(event.target.value as SponsorshipFilter)}>
                  <option value="any">Any sponsorship status</option>
                  <option value="available" disabled={sponsorshipAvailable === 0}>Explicitly available ({sponsorshipAvailable})</option>
                  <option value="unavailable" disabled={sponsorshipUnavailable === 0}>Explicitly unavailable ({sponsorshipUnavailable})</option>
                </select>
              </label>
            </div>}
            <div className="listing-toolbar">
              <div className="results-count">{data ? <><strong>{filteredJobs.length.toLocaleString()}</strong> roles <span>{workMode === "Remote option listed" ? "with a listed remote option" : `in ${city ?? (region === "portland" ? "Portland area" : "San Francisco + Peninsula")}`}</span></> : <span className="loading-label">Loading roles…</span>}</div>
              <div className="toolbar-actions">
                <button className={filtersOpen ? "filter-button active" : "filter-button"} type="button" onClick={() => setFiltersOpen((value) => !value)} aria-expanded={filtersOpen}><SlidersHorizontal size={14} /> Filters {activeFilterCount > 0 && <span>{activeFilterCount}</span>}</button>
                <button className="sort-button" type="button" onClick={() => setSortRecent((value) => !value)}><ArrowDownUp size={14} /> {sortRecent ? "Recent" : "A–Z"}</button>
              </div>
            </div>
            {(loadError || (data?.sources.healthy === 0 && data.jobs.length === 0)) && <div className="feed-alert"><span className="alert-mark">!</span><div><strong>Listings couldn’t load just now.</strong><span>Company boards may be temporarily unavailable. Refresh to try again.</span></div><button type="button" onClick={() => window.location.reload()}>Retry</button></div>}
            {view === "list" ? <>
            <div className="job-list">
              {!data && !loadError && <><JobSkeleton /><JobSkeleton /><JobSkeleton /></>}
              {data && filteredJobs.length === 0 && <div className="empty-state"><div className="empty-icon"><SlidersHorizontal size={19} /></div><h3>No roles match those filters</h3><p>Try a broader search or clear the city filter to see more local openings.</p><button type="button" onClick={() => { setSearch(""); chooseCity(allCities); setRole("all"); setSalary("any"); setSponsorship("any"); setWorkMode(officeMode); }}>Clear all filters</button></div>}
              {visibleJobs.map((job) => <JobCard key={job.id} job={job} active={selectedJob === job.id} />)}
              {visibleCount < filteredJobs.length && <button className="load-more-jobs" type="button" onClick={() => setVisibleCount((count) => count + 48)}>Show more roles</button>}
            </div>
            {data && <div className="list-footer"><span><i className="footer-live-dot" /> {data.sources.healthy} of {data.sources.total} live boards{data.research && <> · {data.research.enriched} researched · {data.research.added} snapshot roles</>}</span><a href="#top">Back to top <ArrowRight size={13} /></a></div>}
          </> : (
            <div className="map-panel" role="region" aria-label="Map of jobs">
              <div className="map-frame">
                {data ? <MapLoader
                  region={region}
                  jobs={filteredJobs}
                  city={city}
                  selectedJob={selectedJob}
                  onJobSelect={(id) => {
                    mapSelection.current = id;
                    setSelectedJob(id);
                    setView("list");
                  }}
                /> : <div className="map-loading"><span className="map-loading-dot" />{loadError ? "Map is ready when listings return" : "Preparing the map"}</div>}
              </div>
              <div className="map-caption">
                <span><MapPin size={13} /> {placesLabel(filteredJobs, city)}</span>
                <span>Pins mark the office building. Dashed pins mark a city center when no address is published.</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <footer className="site-footer"><span>baytech<span className="brand-dot">.</span>jobs</span><span>Better information. Better applications.</span><span className="footer-legal"><Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link></span><span className="footer-refresh"><span /> Updated from employer career boards every 6 hours</span></footer>
    </main>
  );
}

function placesLabel(jobs: Job[], city: string | null) {
  const places = jobPlaces(jobs, city);
  const offices = places.filter(({ office }) => office).length;
  const unplaced = places.filter(({ office }) => !office).reduce((sum, place) => sum + place.jobs.length, 0);
  return `${offices} ${offices === 1 ? "office" : "offices"} · ${jobs.length} ${jobs.length === 1 ? "role" : "roles"}${unplaced ? ` · ${unplaced} without a street address` : ""}`;
}
