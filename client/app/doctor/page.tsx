// Doctor page.
//
// A doctor looks a patient up by email, then sees that patient's daily
// report and readings for a chosen date. Everything here is READ-ONLY:
// there are no add, edit or delete buttons, and the server refuses any
// write to a patient's record with 403 (see server/src/routes/doctor.ts).
//
// Only doctors see this page's content: a patient who opens it is told
// to log in as a doctor. A real product would need a proper
// patient-consent/invite flow; here the doctor looks the patient up by
// email (see the README Notes).

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ReportCard from "../../components/ReportCard";
import {
  clearSession,
  findPatient,
  getPatientDailyReport,
  getSavedUser,
  getToken,
  listPatientReadings,
} from "../../lib/api";
import { PaginatedReadings, Report, User } from "../../lib/types";
import { formatDate, toDateString } from "../../lib/validation";

export default function DoctorPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [patient, setPatient] = useState<{ id: number; name: string; email: string } | null>(null);
  const [selectedDate, setSelectedDate] = useState(toDateString(new Date()));
  const [report, setReport] = useState<Report | null>(null);
  const [readings, setReadings] = useState<PaginatedReadings | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // On first render: send visitors without a token to /login.
  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setUser(getSavedUser());
  }, [router]);

  // Look the patient up, then load their daily report and readings.
  async function handleLookup(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError("");
    setPatient(null);
    setReport(null);
    setReadings(null);
    if (!email.trim()) {
      setError("Please enter the patient's email address.");
      return;
    }
    setBusy(true);
    try {
      const found = await findPatient(email.trim());
      setPatient(found);
      const [daily, list] = await Promise.all([
        getPatientDailyReport(found.id, selectedDate),
        listPatientReadings(found.id, { date: selectedDate, limit: 100 }),
      ]);
      setReport(daily);
      setReadings(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not find that patient.");
    } finally {
      setBusy(false);
    }
  }

  function handleLogout(): void {
    clearSession();
    router.push("/login");
  }

  const isDoctor = user !== null && user.role === "doctor";

  return (
    <div className="page">
      <header className="header">
        <div className="brand">
          Sweety<span>.</span>
        </div>
        <nav>
          <Link href="/">Readings</Link>
          <Link href="/reports">Reports</Link>
          <Link href="/doctor">Doctor</Link>
          {user && <span className="who">{user.name}</span>}
          <button className="button-ghost button-small" type="button" onClick={handleLogout}>
            Log out
          </button>
        </nav>
      </header>

      <h1 style={{ fontSize: 26, marginBottom: 4 }}>Doctor — patient lookup</h1>
      <p className="hint">
        Look a patient up by email and view their readings and daily report.
        This view is read-only: doctors cannot add, edit or delete a
        patient&apos;s readings.
      </p>

      {user && !isDoctor && (
        <div className="card">
          <div className="empty">
            <strong>This page is for doctors</strong>
            Your account is a patient account, so it can only see your own
            readings. Log in with a doctor account (for example the demo
            doctor, doctor@sweety.app) to look up a patient.
          </div>
        </div>
      )}

      {isDoctor && (
        <>
          {error && <p className="error">{error}</p>}

          <div className="card">
            <form onSubmit={handleLookup}>
              <div className="field">
                <label htmlFor="patient-email">Patient&apos;s email</label>
                <input
                  id="patient-email"
                  type="email"
                  placeholder="patient@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="doctor-date">Date</label>
                <input
                  id="doctor-date"
                  type="date"
                  value={selectedDate}
                  max={toDateString(new Date())}
                  onChange={(e) => setSelectedDate(e.target.value)}
                />
              </div>
              <button className="button" type="submit" disabled={busy}>
                {busy ? "Looking up…" : "Look up patient"}
              </button>
            </form>
          </div>

          {patient && (
            <>
              <div className="card">
                <h2>
                  {patient.name} <span className="hint">({patient.email})</span>
                </h2>
                <p className="hint">Read-only view for {formatDate(selectedDate)}.</p>
              </div>

              <ReportCard title="Daily" description="The selected day." report={report} />

              <div className="card">
                <h2 style={{ fontSize: 17 }}>Readings on {formatDate(selectedDate)}</h2>
                {!readings ? (
                  <p className="hint">Loading…</p>
                ) : readings.readings.length === 0 ? (
                  <div className="empty">
                    <strong>No readings on this day</strong>
                    This patient recorded nothing on {formatDate(selectedDate)}.
                  </div>
                ) : (
                  readings.readings.map((reading) => (
                    <div className="reading-row" key={reading.id}>
                      <div className="reading-slot">{reading.slot}</div>
                      <div className="reading-value">
                        {reading.value} <small>mg/dl</small>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </>
      )}

      <p className="footer">Patient data is private — doctors see only the patient they look up.</p>
    </div>
  );
}
