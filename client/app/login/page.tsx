// Log in page.
//
// A small centred card: email and password, an error message when login
// fails, and a link to sign up. A demo login is offered too, so anyone
// can try the app without creating an account.

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { login, saveSession } from "../../lib/api";

// The demo account created by the seed script (server: npm run seed).
const DEMO_EMAIL = "demo@sweety.app";
const DEMO_PASSWORD = "demo1234";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { token, user } = await login(email.trim(), password);
      saveSession(token, user);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // Fill in the demo account's details (the user still presses Log in).
  function fillDemo(): void {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError("");
  }

  return (
    <div className="page narrow">
      <header className="header">
        <div className="brand">
          Sweety<span>.</span>
        </div>
      </header>

      <div className="card">
        <h2>Welcome back</h2>
        <p className="hint">Log in to see your readings and reports.</p>

        {error && <p className="error">{error}</p>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button className="button" type="submit" disabled={busy}>
            {busy ? "Logging in…" : "Log in"}
          </button>
        </form>

        <p className="hint" style={{ marginTop: 16 }}>
          No account yet? <Link href="/signup">Create one</Link>.
        </p>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 17 }}>Try the demo account</h2>
        <p className="hint">
          The demo account already has sample readings, so you can see the
          reports straight away. Email <strong>demo@sweety.app</strong>,
          password <strong>demo1234</strong>.
        </p>
        <button className="button-ghost" type="button" onClick={fillDemo}>
          Fill in demo details
        </button>
      </div>
    </div>
  );
}
