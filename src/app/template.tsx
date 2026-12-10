"use client";

import { motion, useReducedMotion } from "framer-motion";

// Runs on every route change: the incoming page rises into place.
// Reduced motion: no transition. The wrapper is rendered either way so the
// server HTML (which cannot know the preference) matches the client's first
// render; only the transition, which never reaches the HTML, changes.
export default function Template({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
