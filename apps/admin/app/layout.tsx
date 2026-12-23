import type { ReactNode, CSSProperties } from "react";
import brand from "../../../packages/config/brand.json";
import "./style.css";
export const metadata = {
  title: brand.name + " Studio",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={
          {
            "--accent": brand.accent,
            "--bg": brand.background,
          } as CSSProperties
        }
      >
        <header className="brand">{brand.name} Studio</header>
        <main>{children}</main>
      </body>
    </html>
  );
}
