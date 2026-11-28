import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StudyCircle — Medical Study Accountability",
    short_name: "StudyCircle",
    description:
      "Private medical study tracking, daily reflections, streaks, and peer accountability for Arise Recorded Lectures.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0b0e14",
    theme_color: "#6366f1",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-maskable.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
