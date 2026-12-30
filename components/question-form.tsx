"use client";

import { useState } from "react";
import type { OpenQuestion } from "@/lib/application-plan";
import type { SavedAnswers } from "@/lib/auto-apply";

/** Asks the candidate what an employer requires and the account can't answer. */
export function QuestionForm({ questions, applyUrl, onSave }: { questions: OpenQuestion[]; applyUrl: string; onSave: (answers: SavedAnswers) => Promise<void> }) {
  const [answers, setAnswers] = useState<SavedAnswers>(() =>
    Object.fromEntries(questions.flatMap((question) => question.suggestion === undefined ? [] : [[question.key, question.suggestion]])));
  const [saving, setSaving] = useState(false);
  const set = (key: string, value: string | string[]) => setAnswers((current) => ({ ...current, [key]: value }));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    await onSave(answers);
    setSaving(false);
  }

  return (
    <form className="question-form" onSubmit={submit}>
      <p className="account-note">This employer requires these answers. BayTech sends exactly what you enter and reuses it for this employer’s other roles. <a href={applyUrl} target="_blank" rel="noreferrer">Read the posting</a></p>
      {questions.map((question) => {
        const value = answers[question.key];
        const help = <>{question.demographic && <small>Self-identification question.</small>}{question.help && <small className="question-help">{question.help}</small>}</>;
        if (question.type === "multiselect") {
          const chosen = Array.isArray(value) ? value : [];
          return (
            <fieldset key={question.name}><legend>{question.label}</legend>{help}
              {question.options.map((option) => (
                <label key={option.value} className="account-toggle">
                  <input type="checkbox" checked={chosen.includes(option.label)} required={chosen.length === 0}
                    onChange={(event) => set(question.key, event.target.checked ? [...chosen, option.label] : chosen.filter((item) => item !== option.label))} /> {option.label}
                </label>
              ))}
            </fieldset>
          );
        }
        const current = typeof value === "string" ? value : "";
        return (
          <label key={question.name}>{question.label}{help}
            {question.type === "select" ? (
              <select required value={current} onChange={(event) => set(question.key, event.target.value)}>
                <option value="">Choose an answer</option>
                {question.options.map((option) => <option key={option.value} value={option.label}>{option.label}</option>)}
              </select>
            ) : question.type === "textarea" ? (
              <textarea required rows={4} maxLength={5000} value={current} onChange={(event) => set(question.key, event.target.value)} />
            ) : (
              <input required maxLength={500} value={current} onChange={(event) => set(question.key, event.target.value)} />
            )}
          </label>
        );
      })}
      <button type="submit" className="account-quiet" disabled={saving}>{saving ? "Saving…" : "Save answers"}</button>
    </form>
  );
}
