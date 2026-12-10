import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Acoustic Form | Armaan Kazi",
  description:
    "A 3D acoustic simulation tool for architectural shapes. Assign materials to a room's surfaces and see how sound moves through it.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
