import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Soil Moisture Monitor",
  description: "Live ESP32 soil moisture serial monitor",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
