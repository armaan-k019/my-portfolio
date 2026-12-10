import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Prompt Autopsy + 3D Parallax | Midjourney demo | Armaan Kazi",
  description:
    "Paste any Midjourney prompt and image URL. Get a full token-by-token autopsy, a reusable style DNA block, and a live 3D parallax scene reconstructed from your image.",
};

export default function MidjourneyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
