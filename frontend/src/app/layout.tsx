import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WashEase",
  description: "Laundry Pickup and Delivery Management System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      {/*
        The interface uses the operating system's own UI typeface rather than a
        webfont: it is what the shop's own software looks like, it needs no
        network request, and nothing shifts while a font loads.
      */}
      <body>{children}</body>
    </html>
  );
}
