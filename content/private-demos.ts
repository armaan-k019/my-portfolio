// Company demos kept off the public /demos grid. Each opens with its company's
// name as the access code (src/lib/demo-gate.ts). src/proxy.ts blocks their
// pages and API routes without the unlock cookie, and /api/demos/unlock
// returns only the cards a visitor has unlocked. Import this file from server code only, so the list
// never ships in a client bundle.
//
// A slug added here must also be added to GATED_DEMO_SLUGS in
// src/lib/demo-gate.ts (with its COMPANY_CODES entry) and to the matcher in src/proxy.ts.
import type { DemoCard } from "./demos";

export const privateDemoCards: DemoCard[] = [
  {
    slug: "dlr",
    company: "DLR",
    headline: "Reward Hack Probe",
    pitch: "Sample agent rollouts for one coding task run in your browser against a naive grader and a hardened one. Claude reads the reward gap and says which rollouts solved the task and which gamed it.",
    url: "/demos/dlr",
  },
  {
    slug: "harmonic",
    company: "Harmonic",
    headline: "Conjecture vs Counterexample",
    pitch: "Claude proposes conjectures about an integer sequence, and a brute-force search in your browser hunts for the first case that breaks each one. Evidence, not proof: it does not run Lean.",
    url: "/demos/harmonic",
  },
  {
    slug: "thinking-machines",
    company: "Thinking Machines",
    headline: "Nondeterminism Probe",
    pitch: "A float32 split-K matmul in your browser shows how batch size, set by server load, flips a temperature 0 token. Claude explains the divergence and what a batch-invariant kernel costs.",
    url: "/demos/thinking-machines",
  },
  {
    slug: "edison",
    company: "Edison Scientific",
    headline: "Hypothesis Ledger",
    pitch: "Ask a research question. Each round pulls real abstracts, Claude proposes hypotheses with quoted evidence, and code checks every quote word for word. The ledger grows across rounds.",
    url: "/demos/edison",
  },
  {
    slug: "physical-intelligence",
    company: "Physical Intelligence",
    headline: "Policy Failure Replayer",
    pitch: "A scripted grasp policy runs 48 simulated tabletop scenes in your browser. Code logs each failure, Claude groups the failures by root cause, and you replay any episode in 3D.",
    url: "/demos/physical-intelligence",
  },
  {
    slug: "goodfire",
    company: "Goodfire",
    headline: "Feature Finder",
    pitch: "A sparse autoencoder trains in your browser on sentence embeddings. Claude labels each feature from its top examples, and plain code tests every label on sentences Claude never saw.",
    url: "/demos/goodfire",
  },
  {
    slug: "fireworks",
    company: "Fireworks AI",
    headline: "Draft Length Tuner",
    pitch: "Speculative decoding runs in your browser on toy draft and target models. Claude picks a draft length from acceptance stats, code measures the real speedup, and a sampling check shows the output never changes.",
    url: "/demos/fireworks",
  },
  {
    slug: "dream-labs",
    company: "Dream Labs",
    headline: "One Motion, Five Robots",
    pitch: "Draw a pick-and-place path once. Inverse kinematics retargets it onto five arms in your browser, shows where each runs out of reach, joints, wrist, or gripper, and exports the KUKA solution as KRL.",
    url: "/demos/dream-labs",
  },
];
