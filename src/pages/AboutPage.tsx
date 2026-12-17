import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import PageShell, { PageHeading } from "@/components/PageShell";
import { POINT_RULES } from "@/lib/ranks";
import { RESET_LABEL } from "@/lib/time";
import { AFTER_HEADING } from "@/lib/layout";
import { cn } from "@/lib/utils";

function AboutSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="layout gap-y-4">
      <h2 className="display text-h4 lg:col-span-4">{title}</h2>
      <div className="flex max-w-[40rem] flex-col gap-4 text-lead text-ink-2 lg:col-span-8">
        {children}
      </div>
    </section>
  );
}

const AboutPage = () => (
  <PageShell>
    <PageHeading
      title="About ThinkPhil"
      lead="One philosophical statement a day, the same for everyone. You decide where you stand, write why, and then meet the people who see it differently."
    />

    <div className={cn("flex flex-col gap-4", AFTER_HEADING)}>
      <AboutSection title="A daily exercise">
        <p>
          A new statement arrives at {RESET_LABEL}. The 365 statements are numbered, so the one in
          front of you is the same one everyone else is answering today, and the stance map you see
          after writing describes one shared day of thinking. A small team writes and schedules them
          by hand.
        </p>
        <Link to="/" className="arrow-link text-ui text-ink">
          Today&apos;s statement <span className="arrow">→</span>
        </Link>
      </AboutSection>

      <AboutSection title="Discussions">
        <p>
          Every statement has a discussion underneath it, and old ones never close. Today&apos;s
          opens once you have written your own reflection, so your first thoughts are yours before
          anyone else&apos;s arguments shape them.
        </p>
        <p>
          You post under a disguised name such as Wry Stoic or Patient Empiricist, picked for you.
          You can swap it for another until your first comment; after that it stays, so your
          reputation stays with it. Beside each comment is where its author stood on the scale.
        </p>
        <p>
          When someone changes your mind, give them your Δ. You have one per statement, and it is
          worth more than any number of upvotes.
        </p>
        <Link to="/discuss" className="arrow-link text-ui text-ink">
          Read the discussions <span className="arrow">→</span>
        </Link>
      </AboutSection>

      <AboutSection title="Points and titles">
        <ul className="flex flex-col gap-2">
          {POINT_RULES.map((rule) => (
            <li key={rule.label} className="grid grid-cols-[3rem_1fr]">
              <span className="tabular text-ink">{rule.points}</span>
              <span>{rule.label}</span>
            </li>
          ))}
        </ul>
        <p>
          Points earn titles, from Novice to Sage. The leaderboard starts again every Monday, so a
          good week counts even if you joined yesterday.
        </p>
        <p>
          The streak board counts something simpler: the days you come back and answer. Miss a day
          and your streak starts again, though your best run stays with your name.
        </p>
        <Link to="/leaderboard" className="arrow-link text-ui text-ink">
          The leaderboard <span className="arrow">→</span>
        </Link>
      </AboutSection>

      <AboutSection title="Privacy">
        <p>
          There are no accounts, emails or passwords. Your reflection is stored without any name,
          email or location attached, and the list under My reflections is kept in this browser
          alone. Reflections stay private unless you tick &ldquo;Let others read this
          anonymously&rdquo;, and even then they are shown only after a person on the team has
          reviewed them, trimmed to a short excerpt.
        </p>
        <p>
          Discussions are public under your disguised name, and so are the days you answer, for the
          streak board. What you wrote is never attached to that name. The name belongs to this
          browser: clear its data or switch device and you start again with a new one.
        </p>
        <p>
          The Think it through guide is an AI assistant built on Google&apos;s Gemini models. What
          you type to it is sent to Google to generate a reply and is not stored by us. Comments are
          checked by the same models for abuse, personal details and spam before they are posted.
        </p>
      </AboutSection>

      <AboutSection title="Keeping it kind">
        <p>
          Argue with ideas, not people. If you see something that should not be there, report it:
          three reports hide a comment from everyone until the team has looked at it. A reflection
          you report is hidden at once.
        </p>
      </AboutSection>
    </div>
  </PageShell>
);

export default AboutPage;
