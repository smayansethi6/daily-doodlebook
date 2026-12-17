import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Paper laid over the left of the picture, so the words stay readable where the scene reaches them. */
const PAPER_VEIL =
  "bg-[linear-gradient(to_right,#f3eee4_0%,rgb(243_238_228/0.92)_28%,rgb(243_238_228/0.6)_46%,transparent_66%)]";

/**
 * A statement set on its picture. Each picture keeps its scene on the right
 * and leaves the rest as bare paper, the same colour as the page, so it can
 * fill the whole block and run behind the words: a paper veil on the left
 * keeps them readable where the scene comes in. On phones the picture follows
 * the words and slides up under their last lines.
 */
export default function PictureHero({
  src,
  compact = false,
  children,
}: {
  src: string;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden">
      <div
        aria-hidden
        className="absolute inset-y-0 left-1/2 -z-10 hidden w-full max-w-[1600px] -translate-x-1/2 lg:block"
      >
        <img
          src={src}
          alt=""
          decoding="async"
          className={cn(
            "h-full w-full object-cover",
            // The full hero shows the picture down to its faded foot. The
            // shorter thread header centres on the scene and fades its own foot.
            compact
              ? "object-[right_55%] [mask-image:linear-gradient(to_bottom,#000_78%,transparent)] min-[1600px]:[mask-composite:intersect] min-[1600px]:[mask-image:linear-gradient(to_bottom,#000_78%,transparent),linear-gradient(to_right,#000_85%,transparent)]"
              : "object-right-bottom min-[1600px]:[mask-image:linear-gradient(to_right,#000_85%,transparent)]"
          )}
        />
        <div className={cn("absolute inset-0", PAPER_VEIL)} />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[1120px] px-6 md:px-10">
        <div
          className={cn(
            "pt-10 md:pt-12 lg:flex lg:flex-col lg:justify-center",
            compact
              ? "lg:min-h-[480px] lg:max-w-[600px] lg:py-12 xl:min-h-[520px] xl:max-w-[660px]"
              : "lg:min-h-[600px] lg:max-w-[560px] lg:py-16 xl:min-h-[660px] xl:max-w-[640px]"
          )}
        >
          {children}
        </div>
      </div>

      <div
        aria-hidden
        className={cn("relative lg:hidden", compact ? "-mt-10 sm:-mt-16" : "-mt-16 sm:-mt-24")}
      >
        <img
          src={src}
          alt=""
          decoding="async"
          className={cn(
            "block w-full object-cover object-right-bottom",
            compact ? "aspect-square sm:aspect-[16/10]" : "aspect-[4/5] sm:aspect-[4/3]"
          )}
        />
        <div className="absolute inset-x-0 top-0 h-2/5 bg-gradient-to-b from-paper to-transparent" />
      </div>
    </section>
  );
}
