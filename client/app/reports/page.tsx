// Reports page.
//
// Pick a date, and see three reports derived from it:
//   Daily — just that day, with each reading and its slot.
//   Month to date — the 1st of the month up to the selected date.
//   Monthly — the whole previous month.
// Each report shows the highest, lowest and average reading, and how many
// readings there were. When there are no readings, a friendly empty state
// is shown instead of zeros.

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import ReadingChart from "../../components/ReadingChart";
import ReportCard from "../../components/ReportCard";
import { clearSession, getReport, getSavedUser, getToken } from "../../lib/api";
import { Report, User } from "../../lib/types";
import { toDateString } from "../../lib/validation";

export default function ReportsPage() {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [selectedDate, setSelectedDate] = useState(toDateString(new Date()));
  const [daily, setDaily] = useState<Report | null>(null);
  const [monthToDate, setMonthToDate] = useState<Report | null>(null);
  const [monthly, setMonthly] = useState<Report | null>(null);
  const [error, setError] = useState("");

  // Load all three reports for the selected date.
  const loadReports = useCallback(async (date: string) => {
    try {
      setError("");
      const [dailyReport, mtdReport, monthlyReport] = await Promise.all([
        getReport("daily", date),
        getReport("month-to-date", date),
        getReport("monthly", date),
      ]);
      setDaily(dailyReport);
      setMonthToDate(mtdReport);
      setMonthly(monthlyReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the reports.");
    }
  }, []);

  // On first render: send visitors without a token to /login.
  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    setUser(getSavedUser());
  }, [router]);

  // Reload the reports whenever the selected date changes.
  useEffect(() => {
    if (!getToken()) return;
    setDaily(null);
    setMonthToDate(null);
    setMonthly(null);
    loadReports(selectedDate);
  }, [selectedDate, loadReports]);

  function handleLogout(): void {
    clearSession();
    router.push("/login");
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

      <h1 style={{ fontSize: 26, marginBottom: 4 }}>Reports</h1>
      <p className="hint">
        Pick a date. The daily, month-to-date and monthly reports are all
        worked out from that one date.
      </p>

      {error && <p className="error">{error}</p>}

      <div className="card">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="report-date">Date</label>
          <input
            id="report-date"
            type="date"
            value={selectedDate}
            max={toDateString(new Date())}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      <ReportCard title="Daily" description="The selected day." report={daily} />
      <ReportCard
        title="Month to date"
        description="From the 1st of the month to the selected date."
        report={monthToDate}
      />

      <div className="card">
        <h2 style={{ fontSize: 17 }}>Trend this month</h2>
        <p className="hint">
          Your month-to-date readings as a line, oldest to newest.
        </p>
        {monthToDate ? (
          <ReadingChart readings={monthToDate.readings} />
        ) : (
          <p className="hint">Loading…</p>
        )}
      </div>

      <ReportCard
        title="Monthly"
        description="The whole previous month."
        report={monthly}
      />

      <p className="footer">Averages are rounded to one decimal place.</p>
    </div>
  );
}
