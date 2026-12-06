import type { MetadataRoute } from "next";

// 휴대폰 "홈 화면에 추가" 할 때 쓰는 앱 정보 (/manifest.webmanifest)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "명함 네트워크",
    short_name: "명함",
    description: "명함 기반 개인 비즈니스 네트워크",
    lang: "ko",
    start_url: "/people",
    scope: "/",
    display: "standalone", // 주소창 없이 앱처럼
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
