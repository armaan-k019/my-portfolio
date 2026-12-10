import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Photography | Armaan Kazi",
  description:
    "Photographs by Armaan Kazi, grouped by place.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
