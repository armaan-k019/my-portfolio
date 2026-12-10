import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Demos | Armaan Kazi",
  description:
    "Company-specific projects, each built around one problem I wanted to dig into.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
