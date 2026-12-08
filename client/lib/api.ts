// Small helpers for talking to the Sweety API.
//
// Every request goes through apiFetch, which adds the login token (when
// there is one) and turns an error response into a normal Error whose
// message is the one the server sent — so the UI can show it as it is.

import { PaginatedReadings, Reading, Report, User } from "./types";

// The API address, from client/.env.local. Defaults to the local server.
const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

// Where the login token and user live in the browser.
const TOKEN_KEY = "sweety-token";
const USER_KEY = "sweety-user";

// Read the saved login token, or null when nobody is logged in.
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

// Save the token and user after a successful sign up or log in.
export function saveSession(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

// Read the saved user, or null when nobody is logged in.
export function getSavedUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

// Forget the login (used by the Log out button).
export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// One request to the API. Throws an Error with the server's message
// when the server answers with an error status.
async function apiFetch(path: string, options: RequestInit = {}): Promise<unknown> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  // Send the login token when we have one.
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // The server always sends { message: "..." } on errors.
    const message =
      (data as { message?: string }).message || "Something went wrong. Please try again.";
    throw new Error(message);
  }
  return data;
}

// --- Auth ---

// Sign up, then return the token and user.
// The role is "patient" unless the user picks "doctor".
export async function signup(
  name: string,
  email: string,
  password: string,
  role: "patient" | "doctor" = "patient"
): Promise<{ token: string; user: User }> {
  const data = (await apiFetch("/auth/signup", {
    method: "POST",
    body: JSON.stringify({ name, email, password, role }),
  })) as { token: string; user: User };
  return data;
}

// Log in, then return the token and user.
export async function login(
  email: string,
  password: string
): Promise<{ token: string; user: User }> {
  const data = (await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  })) as { token: string; user: User };
  return data;
}

// --- Readings ---

// List my readings, one page at a time. With a date, only that day's
// readings. Page starts at 1; limit defaults to 20 on the server and is
// capped at 100. The answer is { readings, page, limit, total, totalPages }.
export async function listReadings(
  options: { date?: string; page?: number; limit?: number } = {}
): Promise<PaginatedReadings> {
  const params = new URLSearchParams();
  if (options.date) params.set("date", options.date);
  if (options.page) params.set("page", String(options.page));
  if (options.limit) params.set("limit", String(options.limit));
  const query = params.toString();
  return (await apiFetch(`/readings${query ? `?${query}` : ""}`)) as PaginatedReadings;
}

// Add a reading.
export async function addReading(
  date: string,
  slot: string,
  value: number
): Promise<Reading> {
  return (await apiFetch("/readings", {
    method: "POST",
    body: JSON.stringify({ date, slot, value }),
  })) as Reading;
}

// Edit a reading.
export async function updateReading(
  id: number,
  date: string,
  slot: string,
  value: number
): Promise<Reading> {
  return (await apiFetch(`/readings/${id}`, {
    method: "PUT",
    body: JSON.stringify({ date, slot, value }),
  })) as Reading;
}

// Delete a reading.
export async function deleteReading(id: number): Promise<void> {
  await apiFetch(`/readings/${id}`, { method: "DELETE" });
}

// --- Reports ---

// Fetch one report for a selected date.
export async function getReport(
  kind: "daily" | "month-to-date" | "monthly",
  date: string
): Promise<Report> {
  return (await apiFetch(`/reports/${kind}?date=${date}`)) as Report;
}

// --- Doctor (read-only patient lookup) ---

// Find a patient by email. Only doctors can call this (the server
// checks the role); patients get a 403.
export async function findPatient(
  email: string
): Promise<{ id: number; name: string; email: string }> {
  return (await apiFetch(
    `/doctor/patients?email=${encodeURIComponent(email)}`
  )) as { id: number; name: string; email: string };
}

// List a patient's readings, one page at a time (read-only).
export async function listPatientReadings(
  patientId: number,
  options: { date?: string; page?: number; limit?: number } = {}
): Promise<PaginatedReadings> {
  const params = new URLSearchParams();
  if (options.date) params.set("date", options.date);
  if (options.page) params.set("page", String(options.page));
  if (options.limit) params.set("limit", String(options.limit));
  const query = params.toString();
  return (await apiFetch(
    `/doctor/patients/${patientId}/readings${query ? `?${query}` : ""}`
  )) as PaginatedReadings;
}

// A patient's daily report, for one date (read-only).
export async function getPatientDailyReport(
  patientId: number,
  date: string
): Promise<Report> {
  return (await apiFetch(
    `/doctor/patients/${patientId}/reports/daily?date=${date}`
  )) as Report;
}
