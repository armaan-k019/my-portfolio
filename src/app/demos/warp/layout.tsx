import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Agent Run Reviewer | Warp demo | Armaan Kazi",
  description:
    "Paste a coding agent's terminal session. Fixed rules mark risky steps like force pushes and skipped tests, then Claude checks the agent's final claim against the evidence.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
