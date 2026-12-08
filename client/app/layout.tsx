// The root layout: the shared page frame (title, fonts, styles) for
// every page in the app.

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sweety — Blood Glucose Tracker",
  description: "Track your blood glucose readings, four slots a day, and see simple reports.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
