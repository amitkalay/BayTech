"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { MAX_ROLES } from "@/lib/auto-apply";

/** Lets a candidate type any number of job titles. Enter or a comma adds one. */
export function RoleInput({ roles, onChange }: { roles: string[]; onChange: (roles: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const full = roles.length >= MAX_ROLES;

  function add(value: string) {
    const next = [...roles];
    for (const part of value.split(",")) {
      const role = part.trim().replace(/\s+/g, " ").slice(0, 80);
      if (role && next.length < MAX_ROLES && !next.some((item) => item.toLowerCase() === role.toLowerCase())) next.push(role);
    }
    setDraft("");
    if (next.length !== roles.length) onChange(next);
  }

  return (
    <div className="account-field">
      <label htmlFor="role-input">Roles</label>
      <div className="role-input">
        {roles.map((role) => (
          <span key={role} className="role-chip">{role}
            <button type="button" aria-label={`Remove ${role}`} onClick={() => onChange(roles.filter((item) => item !== role))}><X size={12} /></button>
          </span>
        ))}
        <input id="role-input" value={draft} disabled={full} maxLength={200} enterKeyHint="done"
          placeholder={full ? "" : roles.length ? "Add another role" : "Senior Software Engineer"}
          onChange={(event) => event.target.value.includes(",") ? add(event.target.value) : setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add(draft);
            } else if (event.key === "Backspace" && !draft && roles.length) onChange(roles.slice(0, -1));
          }}
          onBlur={() => add(draft)} />
      </div>
      <small>Type a job title and press Enter. Add up to {MAX_ROLES}, such as Senior Software Engineer or Forward Deployed Engineer.</small>
    </div>
  );
}
