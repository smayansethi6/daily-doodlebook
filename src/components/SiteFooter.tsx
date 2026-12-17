import { Link } from "react-router-dom";
import { Wordmark } from "@/components/SiteHeader";
import { RESET_LABEL } from "@/lib/time";

const LINKS = [
  { to: "/", label: "Today" },
  { to: "/discuss", label: "Discussions" },
  { to: "/leaderboard", label: "Leaderboard" },
  { to: "/responses", label: "My reflections" },
  { to: "/about", label: "About" },
];

export default function SiteFooter() {
  return (
    <footer className="mx-auto mt-16 w-full max-w-[1120px] px-6 md:mt-24 md:px-10">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t-[3px] border-double border-ink py-6">
        <Wordmark className="text-lead" />
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="text-meta text-ink-2 hover:text-ink">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-meta text-ink-3 md:ml-auto">
          New statement daily at {RESET_LABEL} · © {new Date().getFullYear()}
        </p>
      </div>
    </footer>
  );
}
