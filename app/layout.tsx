import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CircleProvider } from "@/lib/store";
import { Shell } from "@/components/Shell";
import { Intro } from "@/components/Intro";

export const metadata: Metadata = {
  title: "Swiggy CampusCircle — Smart Campus Group Food Delivery Platform",
  description:
    "One Kitchen Run Instead of Thirty Rider Trips. A personal cart inside a time-limited campus run: one direct payment, live tracking and OTP handover. Built for Swiggy Food for Thought 2.0.",
  applicationName: "Swiggy CampusCircle",
  openGraph: {
    title: "Swiggy CampusCircle",
    description:
      "Smart campus group food delivery: One Kitchen Run Instead of Thirty Rider Trips. A student concept for Swiggy Food for Thought 2.0.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#07070a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-[#ff6a00]/30">
        <Intro />
        <CircleProvider>
          <Shell>{children}</Shell>
        </CircleProvider>
      </body>
    </html>
  );
}
