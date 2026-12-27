<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
    <img src="docs/logo-light.png" alt="Dashboard logo" width="132">
  </picture>
</p>

<h1 align="center">Dashboard</h1>

<p align="center">
  My start page: today's tasks, habits and calendar on one screen, plus live NBA, EuroLeague, Estonian-Latvian league and FIBA Europe Cup views.
</p>

<p align="center">
  <a href="https://erko-dashboard-demo.vercel.app"><img src="https://img.shields.io/badge/Try_the_live_demo-35c4dd?style=for-the-badge" alt="Try the live demo"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs" alt="Next.js 15">
  <img src="https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5">
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 3">
  <img src="https://img.shields.io/badge/TanStack_Query-5-ff4154?style=flat-square&logo=reactquery&logoColor=white" alt="TanStack Query 5">
  <img src="https://img.shields.io/badge/Supabase-2_projects-3ecf8e?style=flat-square&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/PWA-installable-5a0fc8?style=flat-square&logo=pwa&logoColor=white" alt="Installable PWA">
</p>

<br>

<p align="center">
  <img src="docs/screenshots/personal.png" alt="Personal view: greeting, next calendar event, today's tasks and habits as checklists" width="100%">
</p>

> [!NOTE]
> The demo needs no login. Tasks, habits, projects, calendar, notes, files and wishes are made-up sample data that lives in your browser: change anything you like, a reload brings the demo back. The NBA, EuroLeague, Est-Lat and Europe Cup views, Delfi news and the weather are live.

## What's inside

The dashboard is one page with a menu of views. On a computer the views are a bar at the top, with the basketball leagues in a "Korvpall" dropdown; on a phone the menu opens from the side.

### Personal

<table>
  <tr>
    <td width="50%" valign="top">
      <b>Today's Tasks</b><br>
      One checklist for the day, built from three sources: day tasks, project tasks due today and calendar events marked as tasks. Ticking a project task completes it in the project too, and every tick shows at once and rolls back if saving fails. A ring shows the daily score.
    </td>
    <td width="50%" valign="top">
      <b>Habits</b><br>
      Daily habits as checklist rows. A habit can have sub-habits that open under it, and the parent counts as done once all of its children are.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <b>Calendar</b><br>
      Today's and this week's Google Calendar events. Add one-off or weekly events, or mark an event as a task so it shows up in Today's Tasks. A line marks the current time and the header counts down to the next event.
    </td>
    <td width="50%" valign="top">
      <b>Streaks</b><br>
      Consecutive days per habit over the last 400 days. The longest running streak leads with a living flame that burns once today is done and shrinks and dims while today is still open. Bars fill towards the next milestone (3, 7, 14, 30 days and on), and reaching one sets off a small celebration.
    </td>
  </tr>
</table>

The header has a clock, the weather in Tallinn and an animated WebGL sky that changes with the time of day.

### Other views

- **Habits**: the current week or month as a table (switch in the card header), one row per day and one column per habit, with sub-habits grouped under their parent. Columns are headed by an icon picked from the habit's name (`lib/habitIcons.ts`), each group has its own colour, and hovering, focusing or tapping a column highlights it and shows the habit's name. Each day shows its completion and the score counts the days so far. Past days of the shown range can be ticked afterwards.
- **Taskmanager**: every open task in one list, from today's tasks and all projects. The list has four headings: "Täna" (today), "See nädal" (this week), "Järgmine nädal" (next week) and "Kunagi tulevikus" (someday). A due date puts a task under its heading and lifts it as the date gets closer; undated tasks stay where you drag them. On Monday next week's tasks move to this week, and only today and this week count in the score. A column beside the list holds a free-form list of ongoing projects, with a "Tuleviku projektid" (future projects) heading for the ones that wait, and the finished tasks. New tasks go to the Business project, under the heading picked on the new-task row. Filter by date, drag to reorder, set due dates and criticality.
- **Quick Notes**: a single rich-text scratchpad (Tiptap) with headings and bullet or numbered lists that saves as you type.
- **File system**: folders and rich-text files in a tree. Drag to move and reorder. **Open document** shows a file as a page at its own address (`/doc/<id>`), like a word processor; edits in either window reach the other.
- **Wishlist**: things to buy someday, as a plain list. It is the same list as FinanceTracker's Wishlist, so a wish added or changed in either app shows up in the other. A wish has a name and, if you like, a shop link and a price; click any of them to change it in place. The header adds up the prices. The cross on a row asks what happened: **Ostetud** (bought) adds the price as an expense in the chosen FinanceTracker category and moves the wish to FinanceTracker's "Bought" list, **Eemalda** (remove) deletes it. A wish needs a price before it can be marked bought.
- **Goals**: goals grouped by area (health, money, work, personal). Progress comes from where the work already happens: a habit's ticks since the goal began, the bank balance, the share of a project's tasks done or whether a wish was bought; other goals are counted by hand with + and − or a tick. Each meter has a mark where the goal should be today if progress ran evenly from its start to the deadline, and the row says how many days ahead or behind it is. A goal that reaches its target moves to **Saavutatud** (achieved). The pencil on a row edits the goal in place; linking it to another source, such as a new habit, starts it again from today. The table is in `supabase/goals.sql`.
- **Delfi korvpall**: the latest basketball news from [sport.delfi.ee](https://sport.delfi.ee).

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/taskmanager.png" alt="Taskmanager: open tasks under today, this week, next week and someday headings, ongoing and future projects and finished tasks in a column beside them"></td>
    <td width="50%"><img src="docs/screenshots/files.png" alt="File system: folder tree with a note open in the editor"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/wishlist.png" alt="Wishlist: a list of wishes with shop links, prices and a running total"></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/goals.png" alt="Goals: goals grouped by area, each with a segmented meter, a mark for where it should be today and how many days ahead or behind it is"></td>
  </tr>
</table>

### NBA, EuroLeague, Est-Lat Liiga and Europe Cup

All four leagues share the same views:

- **Games** for today, 3 days, 7 days, a month or the whole season. Open a finished game for the full boxscore, including each player's efficiency. NBA and EuroLeague games get their YouTube recap, which plays right in the list.
- **Best performances**: each player's best game in the chosen period, by efficiency (EFF in the NBA, PIR in the EuroLeague, EF in Est-Lat, FIBA EFF in the Europe Cup), points, rebounds or assists.
- **MVP race**: season leaders by efficiency per game with their full stat line.
- **Standings** with home and away records, last 10 games and streaks.
- **Player profile**: tap a player's name for their bio, season averages and last five games (ESPN and the EuroLeague API; for Est-Lat and the Europe Cup worked out from the boxscores).

The Europe Cup view follows only the three Estonian clubs (Pärnu, Tartu and Kalev): their games, the standings of their groups, and best performances and best players (the MVP race under another name) from their own players. Player photos and club colours come from the Est-Lat league site, where the same clubs play; players who are not in that league get their FIBA portrait.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/nba-games.png" alt="NBA games for the last three days with recaps and the best performances"></td>
    <td width="50%"><img src="docs/screenshots/nba-boxscore.png" alt="An NBA game opened to its boxscore"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/nba-mvp.png" alt="NBA MVP race ranked by efficiency per game"></td>
    <td width="50%"><img src="docs/screenshots/nba-standings.png" alt="NBA standings for both conferences"></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/euroleague-games.png" alt="EuroLeague games and best performances by PIR"></td>
    <td width="50%"><img src="docs/screenshots/estlat-games.png" alt="Estonian-Latvian league games and best performances"></td>
  </tr>
</table>

It works on a phone too, and installs as an app (PWA).

<p align="center">
  <img src="docs/screenshots/mobile-personal.png" alt="Personal view on a phone" width="30%">
  &nbsp;
  <img src="docs/screenshots/mobile-nba.png" alt="NBA games on a phone" width="30%">
  &nbsp;
  <img src="docs/screenshots/mobile-taskmanager.png" alt="Taskmanager on a phone" width="30%">
</p>

### iPhone widget

A large home screen widget shows today's tasks and habits with progress, the next calendar event and the weather. Tapping it opens the dashboard web app from the home screen instead of Safari, through a Shortcuts shortcut. iOS has no widgets for web apps, so the widget is a [Scriptable](https://scriptable.app) script that reads a read-only endpoint, `/api/widget`, protected by its own token.

1. Create a token and set it as `DASHBOARD_WIDGET_TOKEN` in `.env.local` and in Vercel. Vercel also needs `TASKS_SUPABASE_SERVICE_ROLE_KEY`.

   ```bash
   openssl rand -hex 32 | pbcopy
   ```

2. Install Scriptable on the iPhone, create a new script and paste in [`scripts/scriptable/dashboard-widget.js`](scripts/scriptable/dashboard-widget.js).
3. Run the script once in the app and enter the dashboard address and the token. Both stay in the phone's Keychain, not in the script.
4. Add the dashboard to the home screen as a web app. Then, in Shortcuts, create a shortcut named `Ava Dashboard` with one action, Open URLs, set to `webapp://<dashboard host>/` (no `https://`, with the trailing slash). Scriptable can't open `webapp://` links itself, so the widget runs this shortcut.
5. Add a large Scriptable widget to the home screen and pick the script. iOS refreshes it about every 15 to 30 minutes.

## How it works

There is no separate backend. The browser reads and writes two Supabase projects directly, under Row Level Security. Everything that needs a secret key, or a site without CORS, goes through Next.js route handlers under `app/api`, which run on Vercel in Frankfurt (`fra1`).

```mermaid
flowchart LR
  subgraph Browser
    UI["Views + TanStack Query"]
  end
  subgraph Supabase
    TM[("TaskManager<br/>tasks, habits, projects,<br/>notes, files")]
    FT[("FinanceTracker<br/>expenses, income,<br/>bank balance")]
  end
  subgraph Next["Next.js route handlers (Vercel fra1)"]
    API["/api/*<br/>session check"]
  end
  PUB["Public APIs<br/>Open-Meteo, Chess.com,<br/>Delfi"]
  EXT["Google Calendar, ESPN,<br/>EuroLeague, estlatbl.com,<br/>fiba.basketball, YouTube, EstHoop"]
  UI --> TM
  UI --> FT
  UI --> PUB
  UI -- "Bearer token" --> API
  API --> EXT
```

- **Two Supabase projects, two sessions.** Tasks and money live in the databases of my other apps, [TaskZen](https://github.com/ErkoKaar/TaskZen) and [FinanceTracker](https://github.com/ErkoKaar/FinanceTracker), which have separate auth. The login form takes an email and two passwords and signs in to both (`providers/AuthProvider.tsx`). The dashboard opens only when both sessions exist.
- **Secrets stay on the server.** Every `/api` route checks the TaskManager session token first (`lib/server/requireUser.ts`). A verified token is remembered for up to five minutes, so a page load does not ask Supabase a dozen times.
- **Strict Content Security Policy.** `middleware.ts` sets a CSP with a new nonce on every request, and `connect-src` lists only the services the browser really talks to.
- **Sports data.** The NBA comes from ESPN's public API, the EuroLeague from its official API, the Est-Lat league is read from the HTML tables on estlatbl.com, since it has no API, and the Europe Cup from the data fiba.basketball embeds in its pages (Next.js RSC payload). All four are mapped to the same types, so one set of components serves every league. Recaps are matched to games through the YouTube Data API, or the channel's RSS feed when no key is set. Server responses are cached, and the league views are also kept in `localStorage` for 24 hours, so they open instantly and refresh in the background. The server cache answers the first request after it expires with the old data and refreshes in the background, so a Vercel cron calls `/api/basketball/refresh` at 22:00 and 04:00 UTC (midnight and six in the morning in Estonia in winter), and the first open of the day already has last night's results. The refresh button at the top of each league view clears that league's server cache (`/api/basketball/revalidate`) and reloads the view.
- **Images.** Player photos go through the Next.js image optimizer (an ESPN PNG drops from about 220 KB to 30 KB as WebP). Est-Lat photos (also used in the Europe Cup view) get their white background removed on a canvas.
- **Demo mode.** With `NEXT_PUBLIC_DEMO_MODE=1` both Supabase clients are swapped for a small in-memory PostgREST stand-in ([`lib/demo`](lib/demo)) seeded with sample data relative to today, and the login is skipped. Calendar and Finance PIN calls are answered in the browser. On the server only the public sports routes stay open, and calendar, PIN and every other keyed route return 404 even if keys were set. The [live demo](https://erko-dashboard-demo.vercel.app) is a second Vercel project built from this repo with that variable.

## Tech stack

| Layer | Tools |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Data | TanStack Query 5 with a `localStorage` persister, Supabase JS |
| UI | Tailwind CSS 3, lucide-react, Recharts, dnd-kit, Tiptap, anime.js, a hand-written WebGL shader for the sky |
| Data sources | Supabase (x2), Google Calendar API, ESPN, EuroLeague API, estlatbl.com, fiba.basketball, YouTube, EstHoop API, Delfi, Chess.com, Open-Meteo |
| Hosting | Vercel, functions in `fra1` |

## Getting started

1. Install dependencies and create your env file:

   ```bash
   npm install
   cp .env.local.example .env.local
   ```

2. Fill in `.env.local`. `.env.local.example` explains each value, including the one-time OAuth setup for Google Calendar.

   | Variable | Used for |
   |---|---|
   | `NEXT_PUBLIC_TASKS_SUPABASE_URL`, `_ANON_KEY` | TaskManager Supabase project (tasks, habits, projects, notes, files) |
   | `NEXT_PUBLIC_FINANCE_SUPABASE_URL`, `_ANON_KEY` | FinanceTracker Supabase project |
   | `NEXT_PUBLIC_ESTHOOP_API_URL` | EstHoop backend; called only from the route handlers, so no CORS entry is needed |
   | `NEXT_PUBLIC_CHESS_USERNAME` | Chess.com username |
   | `DASHBOARD_ALLOWED_USER_ID` | Server only, required: the one TaskManager user the API serves; without it every API request is refused |
   | `GITHUB_TOKEN` | Server only: GitHub contributions, and the EstHoop club schedule read from its private repo (needs `repo` scope) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` | Server only: Google Calendar |
   | `GOOGLE_EXTRA_CALENDAR_IDS` | Server only, optional: comma-separated calendars shared with that Google account, shown next to its own (read-only) |
   | `YOUTUBE_API_KEY` | Server only, optional: recaps for the last 30 days instead of the RSS feed's last few |
   | `FINANCE_WIDGET_PIN` | Server only, optional: PIN lock for the Finance widget |
   | `DASHBOARD_WIDGET_TOKEN`, `TASKS_SUPABASE_SERVICE_ROLE_KEY` | Server only, optional: the [iPhone widget](#iphone-widget) endpoint |
   | `CRON_SECRET` | Server only: lets Vercel's cron call the [league cache refresh](#deployment) |
   | `NEXT_PUBLIC_DEMO_MODE` | `1` runs the demo with sample data and no keys |

3. The tables come from the TaskZen and FinanceTracker projects. The dashboard's own additions are in [`supabase/`](supabase): run them in the TaskManager project's SQL Editor. The Wishlist view uses FinanceTracker's `wishlist_items` table: run FinanceTracker's current `supabase/schema.sql` in the FinanceTracker project so wishes without a price are allowed.

4. Start the dev server and open [localhost:3100](http://localhost:3100):

   ```bash
   npm run dev
   ```

To look around without any accounts or keys, start it in demo mode:

```bash
NEXT_PUBLIC_DEMO_MODE=1 npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 3100 |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run format` | Prettier with Tailwind class sorting |
| `npx tsc --noEmit` | Type check |

## Project structure

```
app/
  page.tsx                 The single page: login gate, menus, header, views
  layout.tsx, manifest.ts  Fonts, providers, sky backdrop, PWA manifest
  api/
    calendar/              Google Calendar (OAuth refresh token)
    nba/, euroleague/, estlat/
                           games, boxscore, leaders, mvp, standings per league
    basketball/            League cache: nightly refresh (cron) and the refresh button's revalidate
    esthoop/               National team games, box scores and players (proxy)
    esthoop-club-*/        Club games of national team players
    finance-pin/           PIN check for the Finance widget
    widget/                Read-only data for the iPhone widget (own token)
components/
  widgets/                 One component per widget or view
  widgets/nba/             League views shared by NBA, EuroLeague and Est-Lat
  ui/                      Card, checklist row, top bar and side menu, sky, rich-text editor and other primitives
lib/
  queries/                 TanStack Query hooks, one file per data source
  nba/, euroleague/, estlat/
                           Server-side league adapters to one shared shape
  basketball/              Shared league code: leaders, periods, YouTube recaps
  supabase/                The two Supabase clients
  server/requireUser.ts    Session and allowed-user check for /api routes
  today.ts                 Today's tasks and habits, shared by the widgets and /api/widget
  demo/                    Demo mode: sample data and in-memory Supabase
  widgets.ts               Which widget belongs to which view
providers/                 AuthProvider (two sessions), QueryProvider (cache persistence)
middleware.ts              Content Security Policy with a per-request nonce
supabase/                  SQL for the dashboard's own columns and tables
scripts/scriptable/        iPhone home screen widget (Scriptable)
docs/screenshots/          README images, taken from the demo
```

## Deployment

Both sites deploy from `main` on Vercel. The dashboard itself needs the variables above in its project settings. `vercel.json` schedules the league cache refresh (`/api/basketball/refresh`, 22:00 and 04:00 UTC); Vercel sends `CRON_SECRET` with each call, so set it in the dashboard project too. The demo skips the refresh. The demo is a separate project with `NEXT_PUBLIC_DEMO_MODE=1` and the public `NEXT_PUBLIC_ESTHOOP_API_URL`, and no other keys.
