"use client";

import { usePathname } from "next/navigation";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

const SHELL_LESS = ["/admin", "/author", "/account", "/read"];

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const bare = SHELL_LESS.some((prefix) => pathname.startsWith(prefix));

  if (bare) return <>{children}</>;

  return (
    <>
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </>
  );
}
