// Auth routes: sign up and log in.
//
// Sign up: POST /api/auth/signup   { name, email, password }
// Log in:  POST /api/auth/login    { email, password }
// Both return { token, user } on success, so the client can store the token
// and show the user's name.

import bcrypt from "bcryptjs";
import { Router } from "express";
import { query } from "../db";
import { signToken } from "../middleware/auth";
import { Role, User } from "../types";

const router = Router();

// The small public shape of a user we send back to the client.
// The password hash is never sent to the client.
function publicUser(user: User): User {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

// Is this a role we recognise? Anything else falls back to "patient".
function parseRole(raw: unknown): Role {
  return raw === "doctor" ? "doctor" : "patient";
}

// Sign up: create a new account.
router.post("/signup", async (req, res) => {
  const { name, email, password, role } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    role?: unknown;
  };

  // Basic checks, with plain messages the UI can show as they are.
  if (!name || !name.trim()) {
    res.status(400).json({ message: "Please enter your name." });
    return;
  }
  if (!email || !email.trim()) {
    res.status(400).json({ message: "Please enter your email address." });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ message: "Password must be at least 6 characters." });
    return;
  }

  // Email addresses are case-insensitive, so always compare lowercase.
  const cleanEmail = email.trim().toLowerCase();

  // Do not let two accounts share one email address.
  const existing = await query(
    "SELECT id FROM users WHERE email = $1",
    [cleanEmail]
  );
  if (existing.rowCount && existing.rowCount > 0) {
    res.status(400).json({ message: "An account with this email already exists." });
    return;
  }

  // bcrypt.hash turns the password into a scrambled hash. The "10" is the
  // cost: how much work the scrambling takes. 10 is the usual default.
  const passwordHash = await bcrypt.hash(password, 10);

  // $1, $2, $3 are placeholders: pg fills them in safely, so a tricky
  // email can never break out of the query (this stops SQL injection).
  // RETURNING gives us back the new row, so we know its id.
  const result = await query(
    "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role",
    [name.trim(), cleanEmail, passwordHash, parseRole(role)]
  );
  const user = result.rows[0] as User;

  // Log the user straight in by returning a token with the new account.
  res.status(201).json({ token: signToken(user.id), user: publicUser(user) });
});

// Log in: check the email and password, then return a token.
router.post("/login", async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    res.status(400).json({ message: "Please enter your email and password." });
    return;
  }

  const result = await query(
    "SELECT id, name, email, role, password_hash FROM users WHERE email = $1",
    [email.trim().toLowerCase()]
  );
  const row = result.rows[0] as
    | (User & { password_hash: string })
    | undefined;

  // bcrypt.compare checks the typed password against the stored hash.
  // We give the same message whether the email or the password was wrong,
  // so nobody can use login errors to find out which emails have accounts.
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    res.status(401).json({ message: "Incorrect email or password." });
    return;
  }

  res.json({ token: signToken(row.id), user: publicUser(row) });
});

export default router;
