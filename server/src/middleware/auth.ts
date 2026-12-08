// JWT authentication middleware.
//
// After logging in, the client sends its token in the header:
//   Authorization: Bearer <token>
// This middleware checks that token, and if it is valid, attaches the
// logged-in user's id to the request so the routes know whose data to use.
// If there is no token, or it is invalid, the request is rejected with 401.

import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { query } from "../db";

// The shape of the data we store inside a login token.
// userId is a number because the users table uses SERIAL (auto-increment).
interface TokenPayload {
  userId: number;
}

// A request that has passed the auth check, with the user id attached.
export interface AuthRequest extends Request {
  userId?: number;
  // The logged-in user's role, filled in by requireDoctor. Patients
  // never need it, so it stays unset for them.
  userRole?: string;
}

/**
 * Check the Authorization header, verify the token, and attach userId.
 * Put this middleware in front of every route that needs a logged-in user.
 */
export function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  // The header looks like "Bearer <token>". Split it and take the token part.
  const header = req.headers.authorization;
  const token = header && header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ message: "Please log in first." });
    return;
  }

  try {
    // jwt.verify checks the signature (so nobody can forge a token) and
    // that the token has not expired.
    const payload = jwt.verify(token, process.env.JWT_SECRET || "") as TokenPayload;
    req.userId = payload.userId;
    next();
  } catch {
    res.status(401).json({ message: "Your session has expired. Please log in again." });
  }
}

/**
 * Create a signed login token for a user. It lasts 7 days, after which the
 * user has to log in again.
 */
export function signToken(userId: number): string {
  return jwt.sign({ userId }, process.env.JWT_SECRET || "", {
    expiresIn: "7d",
  });
}

/**
 * Only let doctors through. Use after requireAuth: it looks up the
 * logged-in user's role in the database and rejects anyone who is not
 * a doctor with 403. The role is checked on the server for every
 * request — the client hiding a button is never enough on its own.
 */
export async function requireDoctor(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  // The user id is already known (requireAuth ran first). Look up
  // their role; a missing account is treated as "not a doctor".
  const result = await query("SELECT role FROM users WHERE id = $1", [
    req.userId,
  ]);
  const role = result.rows[0]?.role as string | undefined;
  if (role !== "doctor") {
    res.status(403).json({ message: "Only doctors can view patient records." });
    return;
  }
  req.userRole = role;
  next();
}
