import type { ReactNode, CSSProperties } from "react";
import Link from "next/link";
import brand from "../../../packages/config/brand.json";
import "./style.css";
export const metadata = {
  title: { default: brand.name, template: "%s · " + brand.name },
  description: "Discover and watch short drama series.",
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: "black-translucent" as const },
};
export const viewport = {
  themeColor: brand.background,
  viewportFit: "cover" as const,
};
const cut = brand.name.search(/[A-Z][a-z]*$/);
const nameStart = cut > 0 ? brand.name.slice(0, cut) : brand.name;
const nameEnd = cut > 0 ? brand.name.slice(cut) : "";
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={
          {
            "--accent": brand.accent,
            "--bg": brand.background,
            "--text": brand.foreground,
            "--muted": brand.muted,
          } as CSSProperties
        }
      >
        <header>
          <Link className="brand" href="/">
            {brand.logoUrl ? (
              <img width="36" alt="" src={brand.logoUrl} />
            ) : (
              <span className="logo">▶</span>
            )}{" "}
            {nameStart}
            <span className="logo">{nameEnd}</span>
          </Link>
          <nav>
            {[
              ["Home", "/", "⌂"],
              ["Explore", "/explore", "⌕"],
              ["My List", "/list", "▣"],
              ["Profile", "/profile", "☺"],
            ].map(([label, url, glyph]) => (
              <Link key={url} href={url}>
                <span className="ico" aria-hidden="true">
                  {glyph}
                </span>
                {label}
              </Link>
            ))}
          </nav>
          <Link className="search" href="/explore" aria-label="Search">
            ⌕
          </Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
