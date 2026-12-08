// Tests for the reading form.
//
// The form checks the spec's rules before sending anything. These tests
// render the real form, fill it in, and check the exact error message
// appears. No network is involved: the validation fails before any
// request is sent, so the API is never called here.

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ReadingForm from "../components/ReadingForm";

function renderForm(existing = [] as never[]) {
  return render(
    <ReadingForm
      editing={null}
      existing={existing}
      onSaved={vi.fn()}
      onCancelEdit={vi.fn()}
    />
  );
}

describe("ReadingForm validation", () => {
  it("shows the exact message when no value is entered", async () => {
    renderForm();
    // Leave the value empty and submit.
    fireEvent.click(screen.getByRole("button", { name: "Add reading" }));
    expect(
      await screen.findByText("Please enter a glucose value.")
    ).toBeInTheDocument();
  });

  it("shows the exact message for a value outside 40–600", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Glucose value (mg/dl)"), {
      target: { value: "700" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add reading" }));
    expect(
      await screen.findByText("Value must be between 40 and 600 mg/dl.")
    ).toBeInTheDocument();
  });

  it("shows the exact message for a duplicate slot on the same day", async () => {
    // An After lunch reading already saved for today.
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
      today.getDate()
    ).padStart(2, "0")}`;
    renderForm([
      { id: 1, date: iso, slot: "After lunch", value: 140 },
    ]);
    fireEvent.change(screen.getByLabelText("Time slot"), {
      target: { value: "After lunch" },
    });
    fireEvent.change(screen.getByLabelText("Glucose value (mg/dl)"), {
      target: { value: "130" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add reading" }));
    expect(
      await screen.findByText("You already have a After lunch reading for this date.")
    ).toBeInTheDocument();
  });
});
