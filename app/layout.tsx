import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Qala Pulse — Павлодар",
  description: "Городская обратная связь: демонстрация и общая рабочая база Павлодара.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">{children}</body>
    </html>
  );
}
