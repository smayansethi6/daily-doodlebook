# Daily Doodlebook

## Setup

1. Copy the example env file into place: `cp .env.example .env`, then fill in the values.
2. Install dependencies (this project uses Node 22+): `npm install`.
3. Run the dev server with `npm run dev`.

For a deployment (e.g. Vercel), add the same `VITE_` variables in the host's environment settings and redeploy: Vite reads them at build time.

## Gemini

- The reflection chat (Ink) and the screen that checks shared reflections both call Gemini from server functions in `api/` (`/api/ink`, `/api/screen`). The browser never sees the key.
- Set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`, default `gemini-3.5-flash-lite`) in `.env` for local dev and in Vercel → Settings → Environment Variables for production. Mark the key **Sensitive** in Vercel.
- Never name it `VITE_GEMINI_API_KEY`: anything prefixed `VITE_` is compiled into the public JavaScript, where Google detects it and suspends the key.
- `npm run dev` serves the `api/` functions too, so Ink works locally.
- Ink's prompt is built on the server, so the endpoint cannot be used as a general-purpose chatbot on your key. Still give the key a daily quota in Google Cloud.

## Supabase

Migrations live in `src/migrations`. Run them in filename order in the Supabase SQL editor. The latest are:

- `20261013_the_other_side.sql`: stance scale, share consent, moderation, and the aggregate-only read path for responses.
- `20261014_lock_down_writes.sql`: the site can only read questions and submit responses. Adding, editing, scheduling and moderating happen in the Supabase dashboard.
- `20261017_daily_rotation_365.sql`: the ThinkPhil 365 statements and the daily rotation.
- `20261027_email_subscribers.sql`: the mailing list (see Daily question emails).
- `20261216_discussions.sql`: threads, votes, Δ, karma and the leaderboard (see Discussions).
- `20261217_answer_streaks.sql`: the days each disguised name answered, and the streak board (see Discussions).

### Daily question

- One question a day, the same for every visitor, changing at 00:00 GST (UTC+4).
- The 365 statements are numbered. Number 1 runs on the day the rotation migration is applied, then one a day, starting again after 365. To restart on another day: `update question_rotation set starts_on = 'YYYY-MM-DD';`
- A row in `question_schedules` (`question_id`, `scheduled_date`) overrides the rotation for that day. New questions you add without a `rotation_position` only appear on dates scheduled for them; to add one to the end of the rotation, give it the next `rotation_position` (366, 367, …).
- The page calls `get_daily_question(target_date)` with today's Dubai date, and a tab left open moves to the new question at midnight. If Supabase is unreachable it shows the last question saved on the device, or a bundled standby one.

## Daily question emails

1. Run `src/migrations/20261027_email_subscribers.sql` in the Supabase SQL editor. The mailing list and delivery log have row-level security enabled and no public access.
2. Verify a sending domain with Resend and create an API key. Set these **server-only** environment variables in Vercel: `SUPABASE_SECRET_KEY` (from Supabase → Settings → API Keys; the older `SUPABASE_SERVICE_ROLE_KEY` also works), `RESEND_API_KEY`, `EMAIL_FROM` (for example `ThinkPhil <questions@yourdomain.com>`), `SITE_URL` (for example `https://thinkphil.com`), and a random `CRON_SECRET` of at least 16 characters. Keep the existing `VITE_SUPABASE_URL`. Never give a Supabase secret key a `VITE_` prefix.
3. Set `VITE_EMAIL_SUBSCRIPTIONS_ENABLED=true` in Vercel and deploy to production. The signup form sends a confirmation email; clicking its link and confirming activates the subscription. Subscribers receive the current Dubai day's question at approximately 08:00 GST via the Vercel cron job, with a link to answer on the site and an unsubscribe link. Vercel Hobby may run the job later in that hour.
4. Confirm with one test address, check the `email_subscribers` row becomes `active`, and check Vercel's Cron Jobs logs after the first run. The current sender supports up to 100 active subscribers per run; add a queue or batch delivery before exceeding that count.

## Discussions, karma and the leaderboard

Every statement that has been asked gets a thread at `/discuss/<question id>`, with nested replies, up and down votes, and one Δ ("this changed my mind") per person per statement. Points: +1 per upvote, −1 per downvote, +2 the first time someone joins a discussion, +10 per Δ. `/leaderboard` has two boards. **Points** ranks by points this week (from Monday 00:00 GST), this month, or all time. **Streaks** (`/leaderboard?board=streaks`) ranks by days in a row answering the daily statement, then by days answered in the last 30, then by best run, and shows each person's last 14 days. `/u/<name>` shows a person's comments and streak.

People post under a generated disguised name (for example "Wry Stoic") tied to a Supabase anonymous session in their browser. They can swap the name until their first comment; after that it is fixed. Today's thread opens once the visitor has written their reflection, with an "open anyway" link.

Features that bring people back:

- **Inbox** (`/inbox`, `my_activity()`): replies to your comments and Δs your comments earned, checked every minute. The header shows a red count for new items. Who gave a Δ is never shown. "Seen" is kept in this browser's localStorage.
- **Answer the other side**: after writing today's reflection, the home page shows the best-scored comment from the opposite side of today's thread with a reply box under it.
- **Streak and rank-up**: the post-answer panel shows this week as seven squares and tomorrow's category. When points carry someone to a new title (Novice → Questioner → …), a toast says so on their next visit.
- **Streak board**: a trigger on `responses` records one row per name per GST day in `answer_days` when an answer arrives from a browser that has a name. The day comes from the server clock, so nobody can claim a day they did not turn up on. `streak_leaderboard()` and `profile_streak()` read it; the table itself is closed to the browser. Streaks count from the day this migration runs, so they can trail the device-only streak in the post-answer panel at first.
- **Did you change your mind?**: on today's thread, someone who answered with a stance can say where they stand after reading. `record_stance_shift()` stores only the move (in `stance_shifts`, never linked to the reflection, which keeps its original stance); `stance_shift_counts()` shows how many have moved and in which direction.

How identity works:

- Reading needs no sign-in. Nothing is created for a visitor until they first answer, vote, post, give a Δ, report, or tap "See yours". When answering, the sign-in is quiet and gives up after 4 seconds: if it fails, the answer is saved without a name and that day counts for nobody.
- At that moment the browser calls `supabase.auth.signInAnonymously()`. Supabase creates a row in `auth.users` with a random UUID and `is_anonymous = true`, and stores the session (access token plus refresh token) in the browser's localStorage. The refresh token keeps the same user for as long as that browser keeps its data.
- The site then calls `ensure_profile()`, which creates a `profiles` row with the same UUID and a generated name. Every write function takes the user from `auth.uid()` in the signed token, so nobody can post or vote as someone else by changing a request.
- Reflections are not linked to this user: `responses` has no user column. Only the day of an answer is stored against the name, in `answer_days`.
- Clearing site data, a private window or another device means a new user and a new name. The old name and its points stay on the board but can't be recovered.
- The team can see in Supabase which UUID wrote which comment, but not who that person is: no email, no name. Supabase's auth logs do keep IP addresses.

Setup, in this order:

1. Run `src/migrations/20261216_discussions.sql`, then `src/migrations/20261217_answer_streaks.sql`, in the Supabase SQL editor.
2. Check that no policy treats signed-in users as the team. This should return no rows: `select tablename, policyname from pg_policies where schemaname = 'public' and 'authenticated' = any(roles);`
3. Supabase → Authentication → Sign In / Providers → turn on **Allow anonymous sign-ins**. Without it, threads are readable but posting and voting show "Discussions are not switched on yet".
4. Supabase → Authentication → Rate Limits: the default allows about 30 anonymous sign-ins per hour per IP address. Every new visitor who answers now signs in, so a classroom sharing one network will hit that: raise it. Leave CAPTCHA off: the site does not send a CAPTCHA token yet, so with it on every anonymous sign-in fails.
5. Deploy the front end.

Moderation: comments are checked by `/api/screen` (Gemini) before posting; three reports from different people hide a comment. In the Table editor → `comments`, set `status` to `removed` to take one down or back to `visible` to restore it. The screen runs in the browser before the database call, so a determined person could skip it: reports and the team are the backstop.

## Look and question pictures

The site is set like a printed journal on warm paper: `paper` #f3eee4 page, `ink` #1d1b18 text, one accent `rubric` #a63d2a, black rules instead of boxes (colours in `tailwind.config.ts`).

Handwriting (Caveat, the `.hand` and `.lined` classes) is kept for the reader's own marks only: the date beside each statement, the circle around their stance, their own writing on lined paper (the answer box, "What you wrote today", My reflections) and the ticks for days they wrote. Other people's words and the interface stay in print.

**Pictures.** A statement gets a picture when `src/assets/questions/NNN.jpg` exists, where NNN is its `rotation_position` (061.jpg is No. 061). Adding the file is enough: it shows behind the statement on Today and its thread, and as a thumbnail in Discussions and Yesterday. Statements without one use the plain layout. 001 to 133 exist so far.

To make a new one in the same style:

1. Generate it at 1536×1024 with this prompt, putting the scene in the brackets: "Editorial illustration blending a finely etched 19th-century engraving with soft sumi-e ink wash: delicate black cross-hatched line work, soft grey washes, and one small accent of brick red (#a63d2a) used sparingly, on warm bone paper (#f3eee4) with subtle grain. [SUBJECT]. The scene sits in the right third of a wide frame and fades softly into bare paper at its edges; the left 60% and the top are empty untouched paper. No border, no frame, no text, no letters, no numbers, no signature."
2. Match its paper to the page: take the median colour of the empty top-left area and scale each channel so it becomes exactly #f3eee4, otherwise a faint box shows around the picture.
3. Save it 1440 px wide as a progressive JPEG at about quality 70 (around 120 KB).

## Managing content

There is no admin panel. Use the Supabase dashboard:

- **Questions:** Table editor → `questions`. Set `stance_enabled`, `stance_label_low` and `stance_label_high` there to change the agree / disagree scale.
- **Scheduling:** Table editor → `question_schedules`.
- **Moderation:** Table editor → `responses`. Entries visitors agreed to share (`share_consent = true`) are shown to others only once `moderation_status` is set to `approved`.



1- font needs to be changed “new question every day at midnight” tuesday 11 august, 2026” . 2- need a nudge - open reflection chat’s “ink” can be changed as well - no need to have a name of the AI. 3- decrease the size of “THINK” a daily exercise in philosophy 4- add an “about” page to the website which talks about what the project is/ why you should collaborate (there can be placeholder text for now) 5-
