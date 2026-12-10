"use client";

import { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, ZoomControl } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { regions, type Region } from "@/lib/job-rules";
import type { Job } from "@/lib/jobs";
import { postingLocation } from "@/lib/job-view";

type Props = {
  region: Region;
  jobs: Job[];
  activeCity: string | null;
  selectedJob: string | null;
  onCitySelect: (city: string) => void;
  onJobSelect: (id: string) => void;
};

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

export default function JobsMap({ region, jobs, activeCity, selectedJob, onCitySelect, onJobSelect }: Props) {
  const groups = useMemo(() => {
    const grouped = new Map<string, Job[]>();
    for (const job of jobs) {
      const key = `${job.city}:${job.latitude},${job.longitude}`;
      const group = grouped.get(key);
      if (group) group.push(job);
      else grouped.set(key, [job]);
    }
    return [...grouped.entries()];
  }, [jobs]);

  return (
    <MapContainer
      center={regions[region].center}
      zoom={9}
      minZoom={8}
      maxZoom={16}
      scrollWheelZoom
      zoomControl={false}
      className="jobs-map"
    >
      <MapResizer />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ZoomControl position="bottomright" />
      {groups.map(([key, placeJobs]) => {
        const first = placeJobs[0];
        const { city } = first;
        return (
          <CircleMarker
            key={key}
            center={[first.latitude, first.longitude]}
            radius={activeCity === city ? 19 : 16}
            pathOptions={{
              color: "#ffffff",
              weight: 4,
              fillColor: activeCity === city ? "#c8ff00" : "#1d1d1f",
              fillOpacity: 1,
            }}
            eventHandlers={{ click: () => onCitySelect(city) }}
          >
            <Popup minWidth={230} maxWidth={300}>
              <div className="map-popup">
                <strong>{first.research?.point ? postingLocation(first) : city}</strong>
                <span>{placeJobs.length} engineering {placeJobs.length === 1 ? "role" : "roles"}{first.research?.point ? "" : " · City center"}</span>
                {placeJobs.slice(0, 5).map((job) => (
                  <button
                    className={`popup-job ${selectedJob === job.id ? "is-selected" : ""}`}
                    key={job.id}
                    onClick={() => onJobSelect(job.id)}
                    type="button"
                  >
                    <span>{job.title}</span>
                    <small>{job.company}</small>
                  </button>
                ))}
                {placeJobs.length > 5 && <small className="popup-more">+ {placeJobs.length - 5} more roles in the list</small>}
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
