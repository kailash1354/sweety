// Tests for the report card and the chart's empty state.
//
// The report card shows the highest, lowest, average and count when
// there are readings, and a friendly message when there are none. The
// chart shows the same friendly empty state instead of crashing on an
// empty list.

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ReadingChart from "../components/ReadingChart";
import ReportCard from "../components/ReportCard";
import { Report } from "../lib/types";

const reportWithReadings: Report = {
  startDate: "2026-10-15",
  endDate: "2026-10-15",
  stats: { highest: 142, lowest: 98, average: 120, count: 3 },
  readings: [
    { id: 1, date: "2026-10-15", slot: "Morning (fasting)", value: 98 },
    { id: 2, date: "2026-10-15", slot: "After breakfast", value: 142 },
    { id: 3, date: "2026-10-15", slot: "After lunch", value: 120 },
  ],
};

const emptyReport: Report = {
  startDate: "2026-10-15",
  endDate: "2026-10-15",
  stats: { highest: null, lowest: null, average: null, count: 0 },
  readings: [],
};

describe("ReportCard", () => {
  it("shows the highest, lowest, average and count", () => {
    render(
      <ReportCard title="Daily" description="The selected day." report={reportWithReadings} />
    );
    expect(screen.getByText("Highest").previousSibling).toHaveTextContent("142");
    expect(screen.getByText("Lowest").previousSibling).toHaveTextContent("98");
    expect(screen.getByText("Average").previousSibling).toHaveTextContent("120");
    expect(screen.getByText("Readings").previousSibling).toHaveTextContent("3");
  });

  it("shows a friendly empty state when there are no readings", () => {
    render(
      <ReportCard title="Daily" description="The selected day." report={emptyReport} />
    );
    expect(screen.getByText("No readings in this period")).toBeInTheDocument();
    // And no misleading zeros.
    expect(screen.queryByText("Highest")).not.toBeInTheDocument();
  });

  it("says it is loading when the report has not arrived yet", () => {
    render(<ReportCard title="Daily" description="The selected day." report={null} />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });
});

describe("ReadingChart", () => {
  it("shows a friendly empty state with no readings, and does not crash", () => {
    render(<ReadingChart readings={[]} />);
    expect(screen.getByText("No readings to chart yet")).toBeInTheDocument();
    expect(document.querySelector("svg")).toBeNull();
  });

  it("draws one dot per reading", () => {
    const { container } = render(<ReadingChart readings={reportWithReadings.readings} />);
    expect(container.querySelectorAll("circle").length).toBe(3);
  });
});
