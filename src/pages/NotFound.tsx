import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import PageShell from "@/components/PageShell";
import { PAGE_TOP } from "@/lib/layout";
import { cn } from "@/lib/utils";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <PageShell>
      <div className={cn("max-w-[48rem]", PAGE_TOP)}>
        <p className="eyebrow">Page not found</p>
        <h1 className="display mt-3 text-h2 md:text-h1">
          Whatever was here does not exist. Or perhaps it never did.
        </h1>
        <Link to="/" className="arrow-link mt-10">
          Today&apos;s statement <span className="arrow">→</span>
        </Link>
      </div>
    </PageShell>
  );
};

export default NotFound;
