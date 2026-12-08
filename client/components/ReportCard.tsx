// One report card: title, date range, the four numbers, and (for the
// daily report) the readings themselves.
//
// Kept in its own file (instead of inside the Reports page) so the
// client tests can render it on its own: the stats display and the
// empty state are both checked in tests/ReportCard.test.tsx.

"use client";

import { Report } from "../lib/types";
import { formatDate } from "../lib/validation";

export default function ReportCard({
  title,
  description,
  report,
}: {
  title: string;
  description: string;
  report: Report | null;
}) {
  if (!report) {
    return (
      <div className="card report-card">
        <h3>{title}</h3>
        <p className="report-range">{description}</p>
        <p className="hint">Loading…</p>
      </div>
    );
  }

  const { stats } = report;
  const empty = stats.count === 0;

  return (
    <div className="card report-card">
      <h3>{title}</h3>
      <p className="report-range">
        {formatDate(report.startDate)}
        {report.startDate !== report.endDate && ` – ${formatDate(report.endDate)}`}
      </p>

      {empty ? (
        <div className="empty">
          <strong>No readings in this period</strong>
          Nothing to summarise yet — add a reading and it will show up here.
        </div>
      ) : (
        <>
          <div className="stats">
            <div className="stat">
              <div className="value">{stats.highest}</div>
              <div className="label">Highest</div>
            </div>
            <div className="stat">
              <div className="value">{stats.lowest}</div>
              <div className="label">Lowest</div>
            </div>
            <div className="stat">
              <div className="value">{stats.average}</div>
              <div className="label">Average</div>
            </div>
            <div className="stat">
              <div className="value">{stats.count}</div>
              <div className="label">Readings</div>
            </div>
          </div>

          {report.readings.length > 0 && title === "Daily" && (
            <div style={{ marginTop: 16 }}>
              {report.readings.map((reading) => (
                <div className="reading-row" key={reading.id}>
                  <div className="reading-slot">{reading.slot}</div>
                  <div className="reading-value">
                    {reading.value} <small>mg/dl</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
