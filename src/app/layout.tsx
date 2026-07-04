import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Psychology Excellence Awards",
  description: "Vote for your favourite candidates in the Psychology Excellence Awards.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
