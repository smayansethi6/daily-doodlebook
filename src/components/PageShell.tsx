import type { ReactNode } from "react";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import { PAGE_TOP } from "@/lib/layout";
import { cn } from "@/lib/utils";

export default function PageShell({
  children,
  className,
  before,
}: {
  children: ReactNode;
  className?: string;
  /** Full-width content between the masthead and the page column: a picture. */
  before?: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <SiteHeader />
      {before}
      <main className={cn("mx-auto w-full max-w-[1120px] flex-1 px-6 md:px-10", className)}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

/** Page title block used by every page except Today. */
export function PageHeading({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={cn("animate-rise", PAGE_TOP)}>
      {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
      <h1 className="display text-h2 md:text-h1">{title}</h1>
      {lead && <p className="mt-5 max-w-[40rem] text-lead text-ink-2">{lead}</p>}
      {children}
    </div>
  );
}
