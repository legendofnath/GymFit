import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Plate Expectations",
    short_name: "Plates",
    description: "Workouts built from the equipment at your gym.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#e9edf2",
    theme_color: "#e9edf2",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
