// EDIT BY NADA: The local entry now opens Observer Reports, whose reviewed Cairo font is served locally.
import type { Metadata } from "next";
import "./globals.css";
import { PreviewDataProvider } from "@/features/preview-data/PreviewDataProvider";
import ObserverGlobalHeader from "@/components/ObserverGlobalHeader";
import { TicketNotificationProvider } from "@/features/notifications/TicketNotificationProvider";
import DevelopmentCustomerAccessGate from "@/features/auth/DevelopmentCustomerAccessGate";

// EDIT BY NADA: Remove unused starter-only Google font loaders so compilation needs no external font requests.
// Keep the old starter CSS/assets on disk; Observer Reports retains its existing local Cairo cascade.

export const metadata: Metadata = {
  title: "Observer Fleet",
  description: "Observer Fleet Intelligence Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body><PreviewDataProvider><TicketNotificationProvider><DevelopmentCustomerAccessGate><div id="observer-global-page"><ObserverGlobalHeader />{children}</div></DevelopmentCustomerAccessGate></TicketNotificationProvider></PreviewDataProvider></body>
    </html>
  );
}
