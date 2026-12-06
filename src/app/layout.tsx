import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "명함 네트워크",
  description: "명함 기반 개인 비즈니스 네트워크",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
