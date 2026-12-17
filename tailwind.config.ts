import type { Config } from "tailwindcss";

// Apple's own interface face where it exists, then the platform's native sans.
const systemSans = [
  "-apple-system",
  "BlinkMacSystemFont",
  '"SF Pro Text"',
  '"Helvetica Neue"',
  '"Segoe UI"',
  "Roboto",
  "Arial",
  "sans-serif",
];

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: systemSans,
        serif: ["Newsreader", "Georgia", '"Times New Roman"', "serif"],
        // A pen, used sparingly: the date, the circle round your stance, and
        // the words you write yourself. Never for other people's words.
        hand: ["Caveat", '"Segoe Print"', '"Bradley Hand"', "cursive"],
      },
      // The site's whole type scale. Interface text is sans; reading text and
      // headings are serif (the .reading and .display classes). Pick a size by
      // its role, never by eye:
      //   meta  counts, dates, captions, hints
      //   ui    body text, labels, links, buttons, section titles
      //   lead  a page's introduction
      //   read  comments, reflections, quotes (serif)
      //   h4    titles in a list: a statement in the archive, a name
      //   h3    a section's heading, big numbers
      //   h2    a statement used as a page heading; page titles on phones
      //   h1    page titles
      //   hero  today's statement
      fontSize: {
        meta: ["12px", { lineHeight: "18px" }],
        ui: ["14px", { lineHeight: "22px" }],
        lead: ["16px", { lineHeight: "26px" }],
        read: ["16px", { lineHeight: "26px" }],
        h4: ["20px", { lineHeight: "26px", letterSpacing: "-0.01em" }],
        h3: ["26px", { lineHeight: "32px", letterSpacing: "-0.015em" }],
        h2: ["34px", { lineHeight: "40px", letterSpacing: "-0.02em" }],
        h1: ["44px", { lineHeight: "48px", letterSpacing: "-0.022em" }],
        hero: ["56px", { lineHeight: "60px", letterSpacing: "-0.025em" }],
        //   hand  handwriting (font-hand); its line height is the ruled line
        hand: ["24px", { lineHeight: "36px" }],
      },
      colors: {
        // ThinkPhil's own palette: warm ink on bone paper, one brick-red
        // rubric. The statement pictures are colour-matched to paper.DEFAULT.
        ink: {
          DEFAULT: "#1d1b18",
          2: "#4f4a43",
          3: "#6b645a",
        },
        paper: {
          DEFAULT: "#f3eee4",
          2: "#ebe4d6",
          3: "#ddd4c3",
        },
        // Fields you write in: a lighter sheet laid on the page.
        sheet: "#fbf8f2",
        rubric: {
          DEFAULT: "#a63d2a",
          soft: "#efdcd2",
        },

        // shadcn/ui tokens, mapped onto the palette above.
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "var(--radius)",
        sm: "var(--radius)",
      },
      transitionTimingFunction: {
        page: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        rise: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        fade: {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        // A pen stroke drawing itself (SVG paths with pathLength="1").
        draw: {
          from: { strokeDashoffset: "1" },
          to: { strokeDashoffset: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        rise: "rise 420ms cubic-bezier(0.22, 1, 0.36, 1) both",
        fade: "fade 200ms cubic-bezier(0.22, 1, 0.36, 1) both",
        draw: "draw 420ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
