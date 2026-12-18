# Daily Lock Pin · Crew heist

A daily lock-picking puzzle you play as a crew of three. Everyone gets the same five-pin lock each day (UK time).
Tap a pin to set its height (1–4), then turn the key. Each pin reports:

- **Set** (tangerine): right height
- **One off** (blue frame): one height away
- **Two or more off** (dashed)

You have 6 turns. Your tier depends on the turn you crack it:

| Cracked on | Tier | Payout into the crew haul |
|---|---|---|
| Turn 1–2 | Kingpin | £1,000,000 (Heist Max. Value) |
| Turn 3 | Elite | £700,000 |
| Turn 4 | Specialist | £350,000 |
| Turn 5–6 | Rookie | £100,000 |
| Not cracked | Locked | £0, and no cut |

## The crew

- Every game is a crew heist. Copy **My Crew Code** to bring friends in, or enter a friend's code to join theirs (3 people at most).
- Any empty seat fills with an **auto player** when you start. Auto players take a turn each time you do.
- Everyone who cracks the lock adds their payout to the **crew haul**, and those who cracked split it equally.
- **Full crew bonus:** if all three crack it, the haul is multiplied by 1.5.
- You see your crew's progress live (turn, how many pins set, cracked or not) but never their heights.
- Crews stick: you play with the same crew every day until someone taps **Leave**.

## How it's built

A plain static site with no build step:

- `index.html`: the page
- `assets/style.css`: blueprint look (Oat Cream, Coffee Blue, Tangerine, deep ink for text)
- `assets/app.js`: the game, auto players, the split, the report and your summary
- `assets/crew.js`: passes crew codes and progress between players
- `assets/config.js`: the online crew settings (empty until you turn crews on)
- `supabase/setup.sql`: the online database's tables, rules and live updates (run once in Supabase)

Your own progress and stats are saved in the browser.

## Test mode (before crews are online)

With `assets/config.js` left empty, the game works fully with auto players, and crew codes only connect
tabs in the same browser. To try two players on one computer, open the game in one tab, and the same address
with `?player=2` on the end in another tab, then join one tab's code from the other.

## Turning on crews (Supabase, about 10 minutes, free)

1. At [supabase.com](https://supabase.com), create a new project (any name, e.g. `daily-pin`). Pick a region near your players, such as London. Save the database password somewhere, though the game never needs it.
2. Open **SQL Editor → New query**, paste in everything from `supabase/setup.sql`, and click **Run**. You should see "Success". (It's safe to run again later.)
3. Open **Authentication → Sign In / Providers** and switch on **Allow anonymous sign-ins**, then save. Players never sign in; this just gives each phone its own id.
4. Open **Project Settings → API Keys** (or **Data API**) and copy two things: the **Project URL** (`https://….supabase.co`) and the **publishable key** (`sb_publishable_…`; older projects call it the **anon** key).
5. Paste them into `assets/config.js`. Both are safe to publish: the rules from step 2 are what protect the data. **Never** use the `service_role` / secret key here.

That's it: crew codes now connect phones anywhere. If Supabase can't be reached, the game falls back to test mode so nobody is stuck.

What the rules allow: players only write their own rows, only crew members can see a crew, a crew holds three at most, and pin heights are never stored. Free projects pause after a week with no visits; a daily game keeps it awake, and you can resume it from the dashboard.

## Publishing

GitHub Pages: Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.

## Analytics

GoatCounter is ready but switched off. Create a Daily Lock Pin site at goatcounter.com, put its code into the commented-out script at the bottom of `index.html`, and remove the comment markers.
