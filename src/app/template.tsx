// Runs on every route change: the incoming page rises into place.
// A CSS animation rather than a JS one, so the server-rendered page is
// painted and starts rising before any JavaScript has loaded. Reduced motion
// is handled in globals.css, so server and client render the same markup
// (no hydration mismatch, see #95).
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-rise">{children}</div>;
}
