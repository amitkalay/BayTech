"use client";

import { divIcon, DomEvent, latLngBounds, point, type LatLngBounds, type Map as LeafletMap } from "leaflet";
import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents, ZoomControl } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { companyLogo } from "@/lib/company-logos";
import { regions, type Region } from "@/lib/job-rules";
import type { Job } from "@/lib/jobs";
import { jobPlaces, postingDetails, type JobPlace } from "@/lib/job-view";

type Props = {
  region: Region;
  jobs: Job[];
  city: string | null;
  selectedJob: string | null;
  onJobSelect: (id: string) => void;
};

const MAX_ZOOM = 19;
const PIN_WIDTH = 62;
const PIN_HEIGHT = 38;
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function MapResizer() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    let frame = 0;
    const refresh = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    };
    const observer = new ResizeObserver(refresh);
    observer.observe(container);
    window.addEventListener("resize", refresh);
    refresh();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", refresh);
    };
  }, [map]);

  return null;
}

function boundsOf(places: JobPlace[]): LatLngBounds {
  return latLngBounds(places.map(({ latitude, longitude }) => [latitude, longitude]));
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function companiesAt(jobs: Job[]) {
  return [...new Map(jobs.map((job) => [job.company, job])).values()];
}

function pinIcon(place: JobPlace, selected: boolean) {
  const companies = companiesAt(place.jobs);
  const logo = companies.length === 1 ? companyLogo(companies[0]) : undefined;
  const label = companies.length === 1 ? companies[0].company : `${companies.length} companies`;
  const mark = logo ? `<img src="${escapeHtml(logo)}" alt="" width="20" height="20">` : `<b>${escapeHtml(label.slice(0, 11))}</b>`;
  return divIcon({
    className: "map-pin-anchor",
    html: `<span class="map-pin${place.office ? "" : " is-approximate"}${selected ? " is-selected" : ""}">${mark}<span>${place.jobs.length}</span></span>`,
    iconSize: [0, 0],
    popupAnchor: [0, -PIN_HEIGHT],
  });
}

function clusterIcon(offices: number, roles: number) {
  return divIcon({
    className: "map-pin-anchor",
    html: `<span class="map-cluster"><strong>${roles}</strong><small>${offices} offices</small></span>`,
    iconSize: [0, 0],
  });
}

/** The city with the most roles. Framing it first shows separate buildings, not one count per city. */
function busiestCity(places: JobPlace[]) {
  const roles = new Map<string, number>();
  for (const { city, jobs } of places) roles.set(city, (roles.get(city) ?? 0) + jobs.length);
  const [top] = [...roles].sort((a, b) => b[1] - a[1]);
  return places.filter(({ city }) => city === top?.[0]);
}

function frame(map: LeafletMap, places: JobPlace[]) {
  map.fitBounds(boundsOf(places), { paddingTopLeft: point(48, 52), paddingBottomRight: point(48, 16), maxZoom: 15, animate: false });
}

/** Group pins that would cover each other at this zoom, largest offices first. */
function clusterPlaces(map: LeafletMap, places: JobPlace[], zoom: number): JobPlace[][] {
  if (zoom >= MAX_ZOOM) return places.map((place) => [place]);
  const clusters: { x: number; y: number; places: JobPlace[] }[] = [];
  for (const place of [...places].sort((a, b) => b.jobs.length - a.jobs.length)) {
    const { x, y } = map.project([place.latitude, place.longitude], zoom);
    const near = clusters.find((cluster) => Math.abs(cluster.x - x) < PIN_WIDTH && Math.abs(cluster.y - y) < PIN_HEIGHT);
    if (near) near.places.push(place);
    else clusters.push({ x, y, places: [place] });
  }
  return clusters.map((cluster) => cluster.places);
}

function PlacePopup({ place, selectedJob, onJobSelect }: { place: JobPlace; selectedJob: string | null; onJobSelect: (id: string) => void }) {
  const { office, jobs } = place;
  const companies = companiesAt(jobs);
  return (
    <div className="map-popup">
      <strong>{companies.length === 1 ? companies[0].company : `${companies.length} companies`}</strong>
      {office ? <>
        <span className="popup-address">{office.address}</span>
        <span>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(office.address)}`} target="_blank" rel="noreferrer">Directions</a>
          {" · "}<a href={office.source} target="_blank" rel="noreferrer">Address source</a>, checked {dateLabel.format(new Date(office.checkedAt))}
        </span>
      </> : <span>{place.city} city center. No street address is published for {jobs.length === 1 ? "this role" : "these roles"}.</span>}
      <div className="popup-jobs">
        {jobs.map((job) => {
          const salary = postingDetails(job).salary;
          return (
            <button
              className={`popup-job ${selectedJob === job.id ? "is-selected" : ""}`}
              key={job.id}
              onClick={() => onJobSelect(job.id)}
              type="button"
            >
              <span>{job.title}</span>
              <small>{companies.length > 1 ? job.company : job.department ?? job.category}{salary && ` · ${salary.text}`}</small>
            </button>
          );
        })}
      </div>
      <small className="popup-more">{jobs.length} engineering {jobs.length === 1 ? "role" : "roles"} here</small>
    </div>
  );
}

function PlaceMarkers({ places, selectedJob, onJobSelect }: { places: JobPlace[]; selectedJob: string | null; onJobSelect: (id: string) => void }) {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const placeKeys = places.map(({ key }) => key).sort().join("|");

  // Frame the busiest offices when the map opens and whenever filters change which ones match.
  useEffect(() => {
    if (!places.length) return;
    map.invalidateSize({ pan: false });
    frame(map, busiestCity(places));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- placeKeys stands for places
  }, [map, placeKeys]);

  const clusters = useMemo(() => clusterPlaces(map, places, zoom), [map, places, zoom]);

  const markers = clusters.map((cluster) => {
    if (cluster.length === 1) {
      const [place] = cluster;
      const names = companiesAt(place.jobs).map(({ company }) => company).join(", ");
      const label = `${names}, ${place.office?.address ?? `${place.city} city center`}, ${place.jobs.length} ${place.jobs.length === 1 ? "role" : "roles"}`;
      return (
        <Marker
          key={place.key}
          position={[place.latitude, place.longitude]}
          icon={pinIcon(place, place.jobs.some((job) => job.id === selectedJob))}
          title={label}
          alt={label}
          riseOnHover
        >
          <Popup minWidth={250} maxWidth={300}>
            <PlacePopup place={place} selectedJob={selectedJob} onJobSelect={onJobSelect} />
          </Popup>
        </Marker>
      );
    }
    const bounds = boundsOf(cluster);
    // A role open in two of these offices still counts once.
    const roles = new Set(cluster.flatMap((place) => place.jobs.map((job) => job.id))).size;
    const label = `${roles} roles at ${cluster.length} offices. Zoom in`;
    return (
      <Marker
        key={`cluster:${cluster.map(({ key }) => key).join("|")}`}
        position={bounds.getCenter()}
        icon={clusterIcon(cluster.length, roles)}
        title={label}
        alt={label}
        eventHandlers={{
          click: () => {
            const target = map.getBoundsZoom(bounds, false, point(80, 80));
            map.setView(bounds.getCenter(), Math.min(MAX_ZOOM, Math.max(target, map.getZoom() + 1)));
          },
        }}
      />
    );
  });

  return <>
    {markers}
    {new Set(places.map(({ city }) => city)).size > 1 && (
      <button
        className="map-show-all"
        type="button"
        ref={(button) => { if (button) DomEvent.disableClickPropagation(button); }}
        onClick={() => frame(map, places)}
      >
        Show all {places.length} places
      </button>
    )}
  </>;
}

export default function JobsMap({ region, jobs, city, selectedJob, onJobSelect }: Props) {
  const places = useMemo(() => jobPlaces(jobs, city), [jobs, city]);

  return (
    <MapContainer
      center={regions[region].center}
      zoom={10}
      minZoom={8}
      maxZoom={MAX_ZOOM}
      scrollWheelZoom
      zoomControl={false}
      className="jobs-map"
    >
      <MapResizer />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={MAX_ZOOM}
      />
      <ZoomControl position="bottomright" />
      <PlaceMarkers places={places} selectedJob={selectedJob} onJobSelect={onJobSelect} />
    </MapContainer>
  );
}
