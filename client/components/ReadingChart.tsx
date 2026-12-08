// A small hand-written SVG line chart of readings over time.
//
// Why hand-written, with no chart library? The chart only needs one
// line, a dot per reading and a few labels. A chart library (like
// Recharts or Chart.js) would add tens of kilobytes and a new
// dependency to learn, for a job twenty lines of SVG can do. Keeping it
// plain also means there is nothing new to install or keep up to date.
//
// Props: the readings to plot, in any order — they are sorted here by
// date, then by slot within the day. With no readings, a friendly
// message is shown instead of an empty chart (and nothing crashes).

"use client";

import { Reading, TIME_SLOTS } from "../lib/types";
import { formatDate } from "../lib/validation";

// Short labels for the four slots, used under each point.
const SLOT_SHORT: Record<string, string> = {
  "Morning (fasting)": "Morning",
  "After breakfast": "Breakfast",
  "After lunch": "Lunch",
  "After dinner": "Dinner",
};

// The chart's size in SVG units. It scales to the card's width.
const WIDTH = 640;
const HEIGHT = 240;
const PAD_LEFT = 44;
const PAD_RIGHT = 12;
const PAD_TOP = 16;
const PAD_BOTTOM = 48;

export default function ReadingChart({ readings }: { readings: Reading[] }) {
  // No readings: say so nicely, instead of drawing an empty chart.
  if (readings.length === 0) {
    return (
      <div className="empty">
        <strong>No readings to chart yet</strong>
        Add a reading and it will show up here as a point on the line.
      </div>
    );
  }

  // Oldest first, morning first within a day.
  const sorted = [...readings].sort((a, b) =>
    a.date === b.date
      ? TIME_SLOTS.indexOf(a.slot) - TIME_SLOTS.indexOf(b.slot)
      : a.date.localeCompare(b.date)
  );

  // The value range, padded a little so the highest and lowest points
  // do not sit on the chart's edge. When every value is the same, give
  // the range a little room so the line is not flat on a border.
  const values = sorted.map((r) => r.value);
  let low = Math.min(...values) - 10;
  let high = Math.max(...values) + 10;
  if (high - low < 20) {
    high += 10;
    low -= 10;
  }

  // Work out where each point goes. X spreads the readings evenly
  // across the chart; Y flips the value (SVG y grows downwards).
  const xFor = (index: number): number =>
    sorted.length === 1
      ? PAD_LEFT + (WIDTH - PAD_LEFT - PAD_RIGHT) / 2
      : PAD_LEFT +
        (index * (WIDTH - PAD_LEFT - PAD_RIGHT)) / (sorted.length - 1);
  const yFor = (value: number): number =>
    PAD_TOP + ((high - value) / (high - low)) * (HEIGHT - PAD_TOP - PAD_BOTTOM);

  const points = sorted.map((reading, index) => ({
    reading,
    x: xFor(index),
    y: yFor(reading.value),
  }));
  const line = points.map((p) => `${p.x},${p.y}`).join(" ");

  // With many points the labels would overlap, so label every point up
  // to 14 readings, and every third point after that. Every point still
  // has a <title>, so hovering (or a screen reader) always gives the
  // full date, slot and value.
  const labelEvery = sorted.length <= 14 ? 1 : 3;

  return (
    <div className="chart" role="img" aria-label={`Line chart of ${sorted.length} readings`}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%">
        {/* The three horizontal guide lines: highest, middle, lowest. */}
        {[high, (high + low) / 2, low].map((value) => (
          <g key={value}>
            <line
              x1={PAD_LEFT}
              x2={WIDTH - PAD_RIGHT}
              y1={yFor(value)}
              y2={yFor(value)}
              className="chart-grid"
            />
            <text x={PAD_LEFT - 6} y={yFor(value) + 4} textAnchor="end" className="chart-axis">
              {Math.round(value)}
            </text>
          </g>
        ))}

        {/* The line itself, then one dot per reading. */}
        <polyline points={line} className="chart-line" />
        {points.map((p, index) => (
          <g key={p.reading.id}>
            <circle cx={p.x} cy={p.y} r={4} className="chart-dot">
              <title>
                {formatDate(p.reading.date)}, {p.reading.slot}: {p.reading.value} mg/dl
              </title>
            </circle>
            {index % labelEvery === 0 && (
              <text x={p.x} y={HEIGHT - 30} textAnchor="middle" className="chart-label">
                {formatDate(p.reading.date).replace(/ \d{4}$/, "")}
              </text>
            )}
            {index % labelEvery === 0 && (
              <text x={p.x} y={HEIGHT - 14} textAnchor="middle" className="chart-label chart-label-soft">
                {SLOT_SHORT[p.reading.slot] ?? p.reading.slot}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p className="chart-caption">
        One point per reading, oldest to newest. Values in mg/dl.
      </p>
    </div>
  );
}
