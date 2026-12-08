// The Express app: wires up JSON parsing, CORS and the routes.
//
// This file only builds the app. src/index.ts starts it and connects to
// the database, so tests can import the app without starting a server.

import cors from "cors";
import express from "express";
import authRoutes from "./routes/auth";
import doctorRoutes from "./routes/doctor";
import readingRoutes from "./routes/readings";
import reportRoutes from "./routes/reports";

const app = express();

// Parse JSON request bodies, e.g. { "value": 120 }.
app.use(express.json());

// Let the Next.js client (a different origin in development) call this API.
app.use(cors());

// A tiny health check, useful to see if the server is up: GET /health
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

// All API routes live under /api.
app.use("/api/auth", authRoutes);
app.use("/api/readings", readingRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/doctor", doctorRoutes);

// Anything else under /api is a 404 with a plain message.
app.use("/api", (_req, res) => {
  res.status(404).json({ message: "Not found." });
});

export default app;
