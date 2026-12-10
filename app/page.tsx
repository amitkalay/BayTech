"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  Clock3,
  Code2,
  Compass,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import MapLoader from "@/components/map-loader";
import type { Job, JobsResponse } from "@/lib/jobs";
import { regions, type Region } from "@/lib/job-rules";
import { matchesPostingEvidence, postingDetails, postingLocation, type SalaryFilter, type SponsorshipFilter } from "@/lib/job-view";

type RoleFilter = "all" | "Software engineering" | "Forward deployed";
const regionOptions: Region[] = ["bay", "portland"];
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const salaryChoices = [100_000, 150_000, 200_000, 250_000, 300_000];
const researchUrl = "https://tech-job-hunt.ryankuck.chatgpt.site/research-snapshot/";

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

function initials(company: string) {
  return company.split(/\s+/).map((word) => word[0]).join("").slice(0, 2).toUpperCase();
}

function ResearchDetails({ research }: { research: NonNullable<Job["research"]> }) {
  const interview = research.interview;
  const scope = interview?.scope === "role" ? "Role interview" : interview?.scope === "company" ? "Company hiring guide" : "Application guidance";
  return (
    <details className="job-research" onClick={(event) => event.stopPropagation()}>
      <summary>Role research</summary>
      {research.address && <p><strong>Office address.</strong> <a href={research.addressSource} target="_blank" rel="noreferrer">{research.address}</a>{!research.point && " · City pin on map"}</p>}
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

function JobCard({ job, active, onSelect }: { job: Job; active: boolean; onSelect: () => void }) {
  const { description, salary, sponsorship } = postingDetails(job);
  return (
    <article
      className={`job-card ${active ? "job-card-active" : ""}`}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onSelect();
        }
      }}
      tabIndex={0}
    >
      <div className="company-mark" aria-hidden="true">{initials(job.company)}</div>
      <div className="job-card-body">
        <div className="company-line">
          <span>{job.company}</span>
          <span className="posted-time"><Clock3 size={12} strokeWidth={1.8} />{job.checkedAt ? `Snapshot · ${dateLabel.format(new Date(job.checkedAt))}` : timeAgo(job.postedAt)}</span>
        </div>
        <h3>{job.title}</h3>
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
          <span className={`role-pill ${job.category === "Forward deployed" ? "role-pill-fde" : ""}`}>
            {job.category === "Forward deployed" ? <Compass size={12} /> : <Code2 size={12} />}{job.category}
          </span>
          <Link href={`/role?id=${encodeURIComponent(job.sourceId ?? job.id)}`} onClick={(event) => event.stopPropagation()} className="apply-link">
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
  const [data, setData] = useState<JobsResponse | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [region, setRegion] = useState<Region>("bay");
  const [city, setCity] = useState<string | null>(null);
  const [activeCity, setActiveCity] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<string | null>(null);
  const [workMode, setWorkMode] = useState<"office" | "remote">("office");
  const [salary, setSalary] = useState<SalaryFilter>("any");
  const [sponsorship, setSponsorship] = useState<SponsorshipFilter>("any");
  const [sortRecent, setSortRecent] = useState(true);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(48);

  useEffect(() => {
    let mounted = true;
    fetch("/api/jobs", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Jobs endpoint unavailable");
        return response.json() as Promise<JobsResponse>;
      })
      .then((result) => { if (mounted) setData(result); })
      .catch(() => { if (mounted) setLoadError(true); });
    return () => { mounted = false; };
  }, []);

  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = (data?.jobs ?? []).filter((job) => {
      const matchesRole = role === "all" || job.category === role;
      const matchesCity = !city || job.city === city;
      const matchesQuery = !query || `${job.title} ${job.company} ${job.city} ${job.department ?? ""} ${postingLocation(job)} ${job.description ?? ""} ${job.research?.responsibility ?? ""}`.toLowerCase().includes(query);
      return job.region === region && (job.workMode === "Remote option listed") === (workMode === "remote") && matchesRole && matchesCity && matchesQuery && matchesPostingEvidence(job, salary, sponsorship);
    });
    return filtered.sort((a, b) => sortRecent
      ? (Date.parse(b.postedAt ?? b.checkedAt ?? "") || 0) - (Date.parse(a.postedAt ?? a.checkedAt ?? "") || 0)
      : a.company.localeCompare(b.company));
  }, [data, search, role, city, salary, sponsorship, workMode, sortRecent, region]);

  const mapJobs = workMode === "office" ? filteredJobs : [];
  const visibleJobs = filteredJobs.slice(0, visibleCount);
  const jobFromMap = selectedJob && filteredJobs.find((job) => job.id === selectedJob);
  if (jobFromMap && !visibleJobs.includes(jobFromMap)) visibleJobs.unshift(jobFromMap);

  const regionJobs = data?.jobs.filter((job) => job.region === region);
  const softwareCount = regionJobs?.filter((job) => job.category === "Software engineering").length ?? 0;
  const fdeCount = regionJobs?.filter((job) => job.category === "Forward deployed").length ?? 0;
  const sponsorshipAvailable = regionJobs?.filter((job) => job.sponsorship?.status === "available").length ?? 0;
  const sponsorshipUnavailable = regionJobs?.filter((job) => job.sponsorship?.status === "unavailable").length ?? 0;
  const selectedCityLabel = city ?? `All ${regions[region].name}`;

  function chooseLocation(nextRegion: Region, nextCity: string | null, keepMenuOpen = false) {
    setRegion(nextRegion);
    setCity(nextCity);
    setActiveCity(nextCity);
    setSelectedJob(null);
    setCityMenuOpen(keepMenuOpen);
  }

  return (
    <main className="app-shell">
      <header className="site-header">
        <a href="#top" className="brand" aria-label="Baytech home">
          <span className="brand-icon"><span /><span /><span /><span /></span>
          <span className="brand-word">baytech<span className="brand-dot">.</span></span>
          <span className="brand-divider" />
          <span className="brand-descriptor">THE BAY AREA JOB MAP</span>
        </a>
        <div className="header-right">
          <span className="live-indicator"><i /> Company career listings</span>
          <a className="header-link" href="https://github.com/amitkalay/BayTech" target="_blank" rel="noreferrer">About <ArrowUpRight size={14} /></a>
        </div>
      </header>

      <section className="intro" id="top">
        <div className="eyebrow"><Sparkles size={13} /> A clearer way to job hunt</div>
        <div className="intro-row">
          <div>
            <h1>Make your next move<br /><span>closer to home.</span></h1>
            <p className="intro-copy">Find software engineering and forward deployed roles across the Bay Area and Portland.</p>
          </div>
          <div className="intro-note"><span className="note-line" /><span>Local roles, mapped<br />from the source.</span></div>
        </div>
        <div className="search-bar">
          <Search size={18} strokeWidth={1.8} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search roles, skills, or companies" aria-label="Search roles, skills, or companies" />
          {search && <button className="clear-search" type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}
          <div className="search-separator" />
          <div className="city-select-wrap">
            <button className="city-select" type="button" onClick={() => setCityMenuOpen((open) => !open)} aria-expanded={cityMenuOpen}>
              <MapPin size={16} /> <span>{selectedCityLabel}</span> <ChevronDown size={15} />
            </button>
            {cityMenuOpen && <div className="city-menu" onKeyDown={(event) => { if (event.key === "Escape") setCityMenuOpen(false); }}>
              <div className="location-region">{regionOptions.map((option) => (
                <button className="location-region-label" key={option} type="button" aria-pressed={region === option} onClick={() => chooseLocation(option, null, true)}>{regions[option].name}</button>
              ))}</div>
              <button className="location-city" type="button" aria-pressed={city === null} onClick={() => chooseLocation(region, null)}>
                All {regions[region].name}{city === null && <Check size={14} />}
              </button>
              {regions[region].cities.map(({ name }) => <button className="location-city" key={name} type="button" aria-pressed={city === name} onClick={() => chooseLocation(region, name)}>
                {name}{city === name && <Check size={14} />}
              </button>)}
            </div>}
          </div>
          <button className="search-action" type="button" onClick={() => setMobileView("list")} aria-label="Search jobs"><ArrowRight size={17} /></button>
        </div>
        <div className="intro-underbar"><span><Check size={13} /> Filter by office or listed remote options</span><span><Clock3 size={13} /> Feeds refresh every 6 hours</span><span><BriefcaseBusiness size={13} /> Apply on company career sites</span></div>
      </section>

      <section className="discovery" aria-label="Job listings and map">
        <div className="results-panel">
          <div className="results-topline">
            <div><span className="section-kicker">THE OPEN ROLE INDEX</span><h2>Find your fit<span className="title-period">.</span></h2></div>
            <div className="mobile-view-toggle" aria-label="Choose list or map view"><button className={mobileView === "list" ? "active" : ""} onClick={() => setMobileView("list")} type="button">List</button><button className={mobileView === "map" ? "active" : ""} onClick={() => setMobileView("map")} type="button">Map</button></div>
          </div>
          <div className="role-tabs" role="tablist" aria-label="Filter by role type">
            <button className={role === "all" ? "role-tab selected" : "role-tab"} onClick={() => setRole("all")} type="button" role="tab" aria-selected={role === "all"}>All roles <span>{regionJobs ? regionJobs.length : "—"}</span></button>
            <button className={role === "Software engineering" ? "role-tab selected" : "role-tab"} onClick={() => setRole("Software engineering")} type="button" role="tab" aria-selected={role === "Software engineering"}>Software engineering <span>{data ? softwareCount : "—"}</span></button>
            <button className={role === "Forward deployed" ? "role-tab selected" : "role-tab"} onClick={() => setRole("Forward deployed")} type="button" role="tab" aria-selected={role === "Forward deployed"}>Forward deployed <span>{data ? fdeCount : "—"}</span></button>
          </div>
          <div className="posting-filters">
            <label>Work location
              <select value={workMode} onChange={(event) => {
                setWorkMode(event.target.value === "remote" ? "remote" : "office");
                chooseLocation(region, null);
              }}>
                <option value="office">Regional office</option>
                <option value="remote">Remote option listed</option>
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
          </div>
          <div className="listing-toolbar">
            <div className="results-count">{data ? <><strong>{filteredJobs.length}</strong> roles <span>{workMode === "remote" ? "with a listed remote option" : `in ${city ?? regions[region].name}`}</span></> : "Loading live listings"}</div>
            <button className="sort-button" type="button" onClick={() => setSortRecent((value) => !value)}><ArrowDownUp size={14} /> {sortRecent ? "Most recent" : "Company A–Z"}</button>
          </div>
          {(loadError || (data?.sources.healthy === 0 && data.jobs.length === 0)) && <div className="feed-alert"><span className="alert-mark">!</span><div><strong>Listings couldn’t load just now.</strong><span>Company boards may be temporarily unavailable. Refresh to try again.</span></div><button type="button" onClick={() => window.location.reload()}>Retry</button></div>}
          <div className="job-list">
            {!data && !loadError && <><JobSkeleton /><JobSkeleton /><JobSkeleton /></>}
            {data && filteredJobs.length === 0 && <div className="empty-state"><div className="empty-icon"><SlidersHorizontal size={19} /></div><h3>No roles match those filters</h3><p>Try a broader search or clear the city filter to see more local openings.</p><button type="button" onClick={() => { setSearch(""); chooseLocation(region, null); setRole("all"); setSalary("any"); setSponsorship("any"); setWorkMode("office"); }}>Clear all filters</button></div>}
            {visibleJobs.map((job) => <JobCard key={job.id} job={job} active={selectedJob === job.id} onSelect={() => { setSelectedJob(job.id); setActiveCity(job.city); }} />)}
            {visibleCount < filteredJobs.length && <button className="load-more-jobs" type="button" onClick={() => setVisibleCount((count) => count + 48)}>Show more roles</button>}
          </div>
          {data && <div className="list-footer"><span><i className="footer-live-dot" /> {data.sources.healthy} of {data.sources.total} live boards{data.research && <> · {data.research.enriched} researched · {data.research.added} snapshot roles</>}</span><a href="#top">Back to top <ArrowRight size={13} /></a></div>}
        </div>

        <aside className={`map-panel ${mobileView === "map" ? "mobile-map-visible" : ""}`} aria-label="Map of jobs">
          <div className="map-head"><div><span className="section-kicker">EXPLORE BY PLACE</span><h2>Work around here<span className="title-period">.</span></h2></div><span className="map-frame-label"><span /> {regions[region].name}</span></div>
          <div className="map-frame">
            {workMode === "remote" ? <div className="map-loading">Check the employer posting for remote regions and requirements.</div> : data ? <MapLoader key={region} region={region} jobs={mapJobs} activeCity={activeCity} selectedJob={selectedJob} onCitySelect={(nextCity) => { setCity(nextCity); setActiveCity(nextCity); }} onJobSelect={(id) => setSelectedJob(id)} /> : <div className="map-loading"><span className="map-loading-dot" />{loadError ? "Map is ready when listings return" : "Preparing the map"}</div>}
            <div className="map-caption"><span><MapPin size={13} /> {groupsLabel(mapJobs)}</span><span>Pan · zoom · explore</span></div>
          </div>
          <div className="map-note"><div className="map-note-icon"><Compass size={16} /></div><p><strong>Your next chapter is closer than you think.</strong><span>Select a marker to explore roles. Pins show a sourced office or a city center.</span></p></div>
          <div className="map-credit">Map data &copy; OpenStreetMap contributors</div>
        </aside>
      </section>

      <footer className="site-footer"><span>baytech<span className="brand-dot">.</span>jobs</span><span>Built for the builders of the Bay.</span><span className="footer-refresh"><span /> Updated from public career boards every 6 hours</span></footer>
    </main>
  );
}

function groupsLabel(jobs: Job[]) {
  const count = new Set(jobs.map((job) => `${job.latitude},${job.longitude}`)).size;
  return `${count} ${count === 1 ? "place" : "places"} · ${jobs.length} ${jobs.length === 1 ? "role" : "roles"}`;
}
