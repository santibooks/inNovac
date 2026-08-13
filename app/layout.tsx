import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quickster · Asistencia por QR",
  description: "Registro de asistencia por código QR",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
