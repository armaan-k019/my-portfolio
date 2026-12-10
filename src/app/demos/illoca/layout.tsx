import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "The Precedent Interpreter | Illoca demo | Armaan Kazi",
  description:
    "Describe a project and get three precedent buildings, what to steal from each, and a first bubble diagram to start from.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
