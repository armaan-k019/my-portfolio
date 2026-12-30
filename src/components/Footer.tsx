"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Ground from "./footer/Ground";

const links = [
  { href: "mailto:archarmaan@gmail.com", label: "Email" },
  { href: "https://www.linkedin.com/in/kaziarmaan/", label: "LinkedIn" },
  { href: "https://github.com/armaan-k019", label: "GitHub" },
  { href: "https://scholar.google.com/citations?hl=en&user=zknNZicAAAAJ", label: "Google Scholar" },
  { href: "https://www.instagram.com/armaankazi019/", label: "Instagram" },
];

export default function Footer() {
  // The chooser is one screen of four tiles, with nothing under it.
  if (usePathname() === "/") return null;
  const link = "tap text-ink underline decoration-transparent underline-offset-4 transition-colors hover:text-[#A65F1C] hover:decoration-current";
  return (
    <footer className="relative">
      <Ground />
      <div className="relative max-w-5xl mx-auto px-6 pt-[190px] pb-7 sm:pt-[246px] flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <p className="meta">&copy; {new Date().getFullYear()} Armaan Kazi</p>
        <nav aria-label="Elsewhere" className="flex flex-wrap gap-x-6 gap-y-2 max-sm:gap-y-4 text-sm font-medium">
          {links.map((l) => (
            <a
              key={l.label}
              href={l.href}
              data-station
              {...(l.href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
              className={link}
            >
              {l.label}
            </a>
          ))}
          <Link href="/about" data-station className={link}>
            About
          </Link>
          <Link href="/" data-station className={link}>
            All sites
          </Link>
        </nav>
        <p className="w-full text-sm text-brown-light">
          Want to get in touch with someone I&apos;ve worked with? Reach out and I&apos;ll make the introduction.
        </p>
        <p className="meta w-full">
          Section through Georgia Tech at 33.7751&deg; N, looking north. Ground from USGS elevation data, heights exaggerated.
        </p>
      </div>
    </footer>
  );
}
