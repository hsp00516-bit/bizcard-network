import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 개발 중 같은 와이파이의 휴대폰에서 접속 허용 (내 PC 주소, 배포에는 영향 없음)
  allowedDevOrigins: ["192.168.0.48"],
  // 첫 주소(/)로 오면 사람 목록으로 보낸다
  async redirects() {
    return [{ source: "/", destination: "/people", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
