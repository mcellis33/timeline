import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Life Timeline",
  description: "Visualize the timeline of your life",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="h-screen overflow-hidden bg-white antialiased">
        {children}
      </body>
    </html>
  );
}
