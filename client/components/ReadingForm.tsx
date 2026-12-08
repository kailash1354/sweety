// The form for adding a reading, and for editing one.
//
// It checks the spec's validation rules before sending anything, and shows
// the exact error message from the spec when a check fails. The server
// checks the same rules again, so the messages stay true even if the
// form's checks are ever bypassed.

"use client";

import { useState } from "react";
import { addReading, updateReading } from "../lib/api";
import { Reading, TIME_SLOTS, TimeSlot } from "../lib/types";
import {
  toDateString,
  validateAgainstExisting,
  validateDate,
  validateValue,
} from "../lib/validation";

interface ReadingFormProps {
  // The reading being edited, or null when adding a new one.
  editing: Reading | null;
  // Every reading the user has, so the form can check the one-slot-per-day
  // and four-per-day rules even when the date is changed.
  existing: Reading[];
  // Called after a reading is saved, so the page can reload its list.
  onSaved: () => void;
  // Called when the user cancels an edit.
  onCancelEdit: () => void;
}

export default function ReadingForm({
  editing,
  existing,
  onSaved,
  onCancelEdit,
}: ReadingFormProps) {
  // Form fields. When editing, start with that reading's values.
  const [date, setDate] = useState(editing ? editing.date : toDateString(new Date()));
  const [slot, setSlot] = useState<TimeSlot>(editing ? editing.slot : "Morning (fasting)");
  const [value, setValue] = useState(editing ? String(editing.value) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Today, as the latest date the date picker allows.
  const today = toDateString(new Date());

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError("");

    // Client-side checks, in a sensible order. Each one shows the exact
    // message from the spec.
    const valueError = validateValue(value);
    if (valueError) {
      setError(valueError);
      return;
    }
    const dateError = validateDate(date);
    if (dateError) {
      setError(dateError);
      return;
    }
    const ruleError = validateAgainstExisting(
      date,
      slot,
      existing,
      editing ? editing.id : undefined
    );
    if (ruleError) {
      setError(ruleError);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateReading(editing.id, date, slot, Number(value));
      } else {
        await addReading(date, slot, Number(value));
      }
      // A fresh form for the next reading (keeps the same date and moves
      // to the next empty slot, which is the usual flow).
      setValue("");
      onSaved();
    } catch (err) {
      // The server's message (for example the duplicate-slot message)
      // is shown exactly as it comes back.
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>{editing ? "Edit reading" : "Add a reading"}</h2>
      <p className="hint">
        {editing
          ? "Change the date, time slot or value, then save."
          : "One reading per time slot, up to four readings a day."}
      </p>

      {error && <p className="error">{error}</p>}

      <div className="form-row">
        <div className="field">
          <label htmlFor="reading-date">Date</label>
          <input
            id="reading-date"
            type="date"
            value={date}
            max={today}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="reading-slot">Time slot</label>
          <select
            id="reading-slot"
            value={slot}
            onChange={(e) => setSlot(e.target.value as TimeSlot)}
          >
            {TIME_SLOTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="field">
        <label htmlFor="reading-value">Glucose value (mg/dl)</label>
        <input
          id="reading-value"
          type="number"
          inputMode="numeric"
          placeholder="e.g. 120"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>

      <div className="form-actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? "Saving…" : editing ? "Save changes" : "Add reading"}
        </button>
        {editing && (
          <button className="button-ghost" type="button" onClick={onCancelEdit}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
