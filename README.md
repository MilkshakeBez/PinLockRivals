# Pin Lock Rivals

A daily lock-picking race. Everyone gets the same five-pin lock each day (UK time), and you race one rival, live.
Tap a pin to set its height (1–6), then turn the key. Each pin reports:

- **Set** (tangerine): right height
- **One off** (blue frame): one height away
- **Two or more off** (dashed)

You get **5 attempts in 60 seconds**. The first to crack it wins the payout for the attempt they cracked it on:

| Cracked on | Tier | Payout to the winner |
|---|---|---|
| Attempt 1–2 | Kingpin | £1,000,000 (Heist Max. Value) |
| Attempt 3 | Elite | £700,000 |
| Attempt 4 | Specialist | £350,000 |
| Attempt 5 | Rookie | £100,000 |

The loser gets £0. If you both crack it, the faster time wins (a tie on time goes to fewer attempts).

## The race

- **Live, 1 vs 1:** share **My Rival Code**, or type in your rival's. When you're both in the game, you each tap **Ready**, and a 3-2-1 starts the race on both phones at once.
- **No rival online?** Race a bot instead. It takes its attempts in real time.
- **You see your rival live:** their attempt number and how many pins they've set, but never their heights. Once they crack it faster than you can, your race ends.
- **Draw:** if neither of you cracks it, you can both vote for a rematch: a fresh lock and a new 60 seconds, up to 3 rematches a day.
- Your rival stays your rival every day until someone taps **Leave**.

## Training and How to Play

- Your first game is always a **training race** on a practice lock against the **Rookie Bot**. Coach cards walk you through it (the clock, your rival, setting pins, turning the key, and what the colours mean), and the clock pauses while a card is up.
- You go again, on a new practice lock each time, until you beat the bot. Then the daily race unlocks.
- The **?** button (top right) and **How to play** in the lobby open the rules at any time.
- Add `?training=1` to the address to replay the training race (handy for testing).

## How it's built

A plain static site with no build step:

- `index.html`: the page
- `assets/style.css`: blueprint look (Oat Cream, Coffee Blue, Tangerine, deep ink for text)
- `assets/app.js`: the game, the 60-second clock, bots, training and coach cards, the race result and your summary
- `assets/crew.js`: passes rival codes, Ready taps (live presence) and progress between players
- `assets/config.js`: the online crew settings (empty until you turn crews on)
- `assets/othergames.js`: the "Play other games" button and the Daily Heist / Big Link cards at the end of the race report (shows "Played today ✓" once you have finished one on this phone)
- `supabase/setup.sql`: the online database's tables, rules and live updates (run once in Supabase)
- `supabase/players-per-day.sql`: the "unique players per day" chart query for Supabase
- `supabase/players-per-day-both-games.sql`: the same chart with Pin Lock Rivals and Big Link side by side (they share a project)

Your own progress and stats are saved in the browser.

## Test mode (before online races are on)

With `assets/config.js` left empty, the game works fully against bots, and rival codes only connect
tabs in the same browser. To try a live race on one computer, open the game in one tab, and the same address
with `?player=2` on the end in another tab, join one tab's code from the other, then tap Ready in both.

## Updating Supabase for rival races (once)

If your Supabase project was set up for crews, paste the whole of `supabase/setup.sql` into **SQL Editor → New query** again and click **Run**. It keeps your data, limits each room to two players, and allows rematches. Ready taps use Realtime presence: in **Realtime → Settings**, leave **Allow public access** switched on (the default).

## Where the online races live

Since 21/12/2026 Pin Lock Rivals shares its Supabase project with Big Link (the free plan allows two projects, and Daily Heist has the other). The tables don't overlap: Pin Lock Rivals uses `crew_members`, `crew_days` and `plays`; Big Link uses `results`. Running either game's `setup.sql` never touches the other's tables.

## Turning on online races (Supabase, about 10 minutes, free)

1. At [supabase.com](https://supabase.com), create a new project (any name, e.g. `daily-pin`). Pick a region near your players, such as London. Save the database password somewhere, though the game never needs it.
2. Open **SQL Editor → New query**, paste in everything from `supabase/setup.sql`, and click **Run**. You should see "Success". (It's safe to run again later.)
3. Open **Authentication → Sign In / Providers** and switch on **Allow anonymous sign-ins**, then save. Players never sign in; this just gives each phone its own id.
4. Open **Project Settings → API Keys** (or **Data API**) and copy two things: the **Project URL** (`https://….supabase.co`) and the **publishable key** (`sb_publishable_…`; older projects call it the **anon** key).
5. Paste them into `assets/config.js`. Both are safe to publish: the rules from step 2 are what protect the data. **Never** use the `service_role` / secret key here.

That's it: rival codes now connect phones anywhere. If Supabase can't be reached, the game falls back to test mode so nobody is stuck.

What the rules allow: players only write their own rows, only the two players in a room can see it, a room holds two at most, and pin heights are never stored. Free projects pause after a week with no visits; a daily game keeps it awake, and you can resume it from the dashboard.

## Publishing

The game lives at **https://milkshakebez.github.io/pinlockrivals/** (the repo was renamed from `dailypin` to `pinlockrivals` on 20/12/2026; saved progress still uses `dailypin:` keys on purpose, so nobody loses their streak).


GitHub Pages: Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.

## Analytics

GoatCounter is ready but switched off. Create a Pin Lock Rivals site at goatcounter.com, put its code into the commented-out script at the bottom of `index.html`, and remove the comment markers.

### Players per day (Supabase)

Every race is counted in the `plays` table when it starts and again when it ends: bot races, live rival races and the training race. Only the day, the kind of race, the result and the number of attempts are saved, never the pin heights. To chart it, paste `supabase/players-per-day.sql` into **SQL Editor** and click **Run**, then switch the results to **Chart**. Before 21/12/2026 only live rival races were saved, so 20/12 and the morning of 21/12 show too few players.
