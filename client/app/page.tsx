// Readings page (the home page).
//
// Shows the add/edit form, the readings for the selected day (with edit
// and delete buttons), and the full reading history, one page at a time
// with Previous / Next buttons. Only logged-in users can see it: without
// a token, the page sends the user to /login.

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import ReadingForm from "../components/ReadingForm";
import {
  clearSession,
  deleteReading,
  getSavedUser,
  getToken,
  listReadings,
} from "../lib/api";
import { PaginatedReadings, Reading, User } from "../lib/types";
import { formatDate, toDateString } from "../lib/validation";

// How many readings one history page shows.
const HISTORY_PAGE_SIZE = 10;

export default function ReadingsPage() {
  const router = useRouter();

  // The logged-in user, the selected day, and the readings for that day.
  const [user, setUser] = useState<User | null>(null);
  const [selectedDate, setSelectedDate] = useState(toDateString(new Date()));
  const [dayReadings, setDayReadings] = useState<Reading[]>([]);
  // The reading being edited, or null when adding a new one.
  const [editing, setEditing] = useState<Reading | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // The full history, one page at a time, as the API returns it.
  const [history, setHistory] = useState<PaginatedReadings | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  // Load the readings for one day (used by the form's duplicate checks
  // and by the day list). At most 4 readings fit in a day, so one page
  // of 100 always holds the whole day.
  const loadDayReadings = useCallback(async (date: string) => {
    try {
      setError("");
      const page = await listReadings({ date, page: 1, limit: 100 });
      setDayReadings(page.readings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your readings.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Load one page of the full history.
  const loadHistory = useCallback(async (page: number) => {
    try {
      const result = await listReadings({ page, limit: HISTORY_PAGE_SIZE });
      setHistory(result);
      setHistoryPage(result.page);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your readings.");
    }
  }, []);

  // On first render: send visitors without a token to /login, then load.
  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setUser(getSavedUser());
    loadDayReadings(selectedDate);
    loadHistory(1);
  }, [router, loadDayReadings, loadHistory, selectedDate]);

  // After a save, reload both lists and stop editing.
  function handleSaved(): void {
    setEditing(null);
    setNotice("Reading saved.");
    loadDayReadings(selectedDate);
    loadHistory(historyPage);
  }

  // Delete a reading, after asking first.
  async function handleDelete(reading: Reading): Promise<void> {
    if (!window.confirm(`Delete the ${reading.slot} reading of ${reading.value} mg/dl?`)) {
      return;
    }
    try {
      await deleteReading(reading.id);
      setNotice("Reading deleted.");
      loadDayReadings(selectedDate);
      loadHistory(historyPage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the reading.");
    }
  }

  function handleLogout(): void {
    clearSession();
    router.push("/login");
  }

  // Start editing a reading from the history: jump the day picker to
  // that reading's date so the form shows it in context.
  function handleEditFromHistory(reading: Reading): void {
    setEditing(reading);
    setSelectedDate(reading.date);
    setNotice("");
  }

  return (
    <div className="page">
      <header className="header">
        <div className="brand">
          Sweety<span>.</span>
        </div>
        <nav>
          <Link href="/">Readings</Link>
          <Link href="/reports">Reports</Link>
          {user && user.role === "doctor" && <Link href="/doctor">Doctor</Link>}
          {user && <span className="who">{user.name}</span>}
          <button className="button-ghost button-small" type="button" onClick={handleLogout}>
            Log out
          </button>
        </nav>
      </header>

      {error && <p className="error">{error}</p>}
      {notice && <p className="note">{notice}</p>}

      <div className="card">
        <ReadingForm
          key={editing ? `edit-${editing.id}` : "add"}
          editing={editing}
          existing={dayReadings}
          onSaved={handleSaved}
          onCancelEdit={() => setEditing(null)}
        />
      </div>

      <div className="card">
        <h2>Your readings</h2>
        <p className="hint">Pick a day to see what you recorded.</p>

        <div className="field">
          <label htmlFor="view-date">Date</label>
          <input
            id="view-date"
            type="date"
            value={selectedDate}
            max={toDateString(new Date())}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>

        {loading ? (
          <p className="hint">Loading your readings…</p>
        ) : dayReadings.length === 0 ? (
          <div className="empty">
            <strong>No readings on {formatDate(selectedDate)} yet</strong>
            Add your first reading above — morning fasting is a good place
            to start.
          </div>
        ) : (
          dayReadings.map((reading) => (
            <div className="reading-row" key={reading.id}>
              <div>
                <div className="reading-slot">{reading.slot}</div>
                <div className="reading-date">{formatDate(reading.date)}</div>
              </div>
              <div className="reading-value">
                {reading.value} <small>mg/dl</small>
              </div>
              <div className="reading-actions">
                <button
                  className="button-ghost button-small"
                  type="button"
                  onClick={() => {
                    setEditing(reading);
                    setNotice("");
                  }}
                >
                  Edit
                </button>
                <button
                  className="button-danger"
                  type="button"
                  onClick={() => handleDelete(reading)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="card">
        <h2>Reading history</h2>
        <p className="hint">
          All your readings, oldest first, {HISTORY_PAGE_SIZE} to a page.
        </p>

        {!history ? (
          <p className="hint">Loading your history…</p>
        ) : history.total === 0 ? (
          <div className="empty">
            <strong>No readings yet</strong>
            Add your first reading above and it will show up here.
          </div>
        ) : (
          <>
            {history.readings.map((reading) => (
              <div className="reading-row" key={reading.id}>
                <div>
                  <div className="reading-slot">{reading.slot}</div>
                  <div className="reading-date">{formatDate(reading.date)}</div>
                </div>
                <div className="reading-value">
                  {reading.value} <small>mg/dl</small>
                </div>
                <div className="reading-actions">
                  <button
                    className="button-ghost button-small"
                    type="button"
                    onClick={() => handleEditFromHistory(reading)}
                  >
                    Edit
                  </button>
                  <button
                    className="button-danger"
                    type="button"
                    onClick={() => handleDelete(reading)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}

            <div className="pagination">
              <button
                className="button-ghost button-small"
                type="button"
                disabled={history.page <= 1}
                onClick={() => loadHistory(history.page - 1)}
              >
                Previous
              </button>
              <span className="pagination-info">
                Page {history.page} of {history.totalPages} · {history.total} readings
              </span>
              <button
                className="button-ghost button-small"
                type="button"
                disabled={history.page >= history.totalPages}
                onClick={() => loadHistory(history.page + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
      </div>

      <p className="footer">
        Sweety keeps your readings private — you only ever see your own.
      </p>
    </div>
  );
}
