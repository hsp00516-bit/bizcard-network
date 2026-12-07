import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "명함 네트워크",
  description: "명함 기반 개인 비즈니스 네트워크",
  applicationName: "명함 네트워크",
  // 개인 앱이므로 검색엔진에 노출하지 않음
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  // 아이폰 홈 화면 앱 설정
  appleWebApp: {
    capable: true,
    title: "명함",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // 아이폰 노치·홈 막대 영역까지 화면 사용
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-canvas font-sans">{children}</body>
    </html>
  );
}
