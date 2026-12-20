import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gyomusil — 일반계 고등학교 교무 ERP",
    short_name: "Gyomusil",
    description:
      "교사 취합·공지·학사일정·수당 검증·감독·결보강·정기고사·규정 검색을 통합한 일반계 고등학교 교무실 업무 플랫폼",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F6F3",
    theme_color: "#111111",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
