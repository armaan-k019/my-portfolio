import type { Metadata } from "next";

// The page is a client component, so its metadata lives here.
export const metadata: Metadata = {
  title: "Drift Detection + Candidate Trajectory | Rho demo | Armaan Kazi",
  description:
    "Two builds for Rho: spend anomaly detection for finance teams, and a hiring lens that plots candidates by trajectory and audits their claims against corroborating evidence.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
