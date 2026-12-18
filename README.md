# Daily Pin · Crew heist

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
- `firebase/database.rules.json`: security rules for the online database

Your own progress and stats are saved in the browser.

## Test mode (before crews are online)

With `assets/config.js` left empty, the game works fully with auto players, and crew codes only connect
tabs in the same browser. To try two players on one computer, open the game in one tab, and the same address
with `?player=2` on the end in another tab, then join one tab's code from the other.

## Turning on crews (about 10 minutes, free)

1. Go to [console.firebase.google.com](https://console.firebase.google.com), sign in with a Google account, and click **Create a project**. Call it `daily-pin`. You can turn Google Analytics off.
2. In the project, open **Build → Authentication → Get started**, choose **Anonymous**, switch it on, and save. (Players never sign in; this just gives each phone an id.)
3. Open **Build → Realtime Database → Create database**. Pick a location near your players (for example `europe-west1`) and start in **locked mode**.
4. In the database, open the **Rules** tab, replace everything with the contents of `firebase/database.rules.json`, and click **Publish**.
5. Go to **Project settings** (the gear icon) → **Your apps** → the **</>** (web) button. Register an app called `daily-pin`. You don't need Firebase Hosting.
6. Firebase shows a `firebaseConfig` block. Copy its values into `assets/config.js` (there's an example there). These values are safe to publish: the rules from step 4 are what protect the data.
7. Back in **Authentication → Settings → Authorized domains**, add `milkshakebez.github.io`.

That's it: crew codes now connect phones anywhere. The free plan is far beyond what a daily puzzle needs.

## Publishing

GitHub Pages: Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.

## Analytics

GoatCounter is ready but switched off. Create a Daily Pin site at goatcounter.com, put its code into the commented-out script at the bottom of `index.html`, and remove the comment markers.
