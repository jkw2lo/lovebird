# Lovebird

A wedding planner in an app. It tells you what to plan and book, in what order, and keeps everything in one place: vendors and their quotes, the budget, links and inspiration, the guest list, the seating chart, and the day-of timeline.

## Run it

You need Node 18+.

```bash
npm install
npm run dev
```

Then open http://localhost:5190. (`npm start` builds and serves the production version on the same port.)

### The online copy

Every push to `main` runs the tests, builds the app and publishes it to https://jkw2lo.github.io/lovebird/ (see `.github/workflows/pages.yml`). It works on any device, including your phone, with two differences: there's no `data` folder, and link previews don't work. Until you set up another place to save, events are only in that browser. **Settings → Where your events are saved** has the choices: sign in with Google (needs [setup](#google-sign-in)), keep a JSON file up to date in a folder you choose (Chrome and Edge on a computer), or export backups. Signing in on both is also how the online copy and the one on your computer stay the same.

## What's in it

- **Today**: a countdown, the one step to do next with the button that starts it, what comes after that, nudges (a vendor's hold on your date is about to expire, a payment is due, a budget line is over), and a summary of vendors, budget and guests. When you start a step, a bar on that page shows what you came to do and, once it's done, takes you to the next one.
- **Plan**: about 55 steps in nine phases, from "talk through what you both want" to thank-you notes. Each step explains why it matters, gives tips, and links to the part of the app where you do it. Once your date is set, every step gets a suggested deadline. With less than 13 months to go, the deadlines are squeezed to fit the time between when you started and the wedding. Booking a vendor checks off its step, and so do things the app can see (a date is set, everyone attending has a seat). Optional steps can be marked "Not for us", and you can add your own.
- **Vendors**: 17 kinds of vendor, each with a short explainer, the details worth comparing, and the questions to ask before signing. For each option you can save its link (the photo and name are pulled in), contacts, status (saved, contacted, quote in, meeting, booked, passed), whether it's free on your date or holding it, quotes with deposits and due dates, notes, pros and cons, and answers to the questions. **Compare** lines up the options side by side and highlights the lowest price. **Book** records the contract and adds the deposit and balance to your payment schedule.
- **Replies and visits** (on each vendor's page and on Today): mark a vendor contacted and Lovebird reminds you to follow up after a week without a reply (three days when the wedding is under 60 days away; you can change the date). Plan calls, tours, tastings and fittings with a day and time; afterwards Today asks how it went and opens the note-taking screen.
- **Ready-to-send emails**: **Write to them** on a vendor's page drafts a first email for that kind of vendor from your date, place and guest count, with the few questions to ask first. If they don't answer, it drafts a short follow-up. Edit it, then copy it or open it in your email app; Lovebird never sends anything itself.
- **Discover venues** (Vendors → Venue): 66 venues researched in October 2026 across **Toronto** (43, including restaurants with great food and views, Toronto Island and the Distillery District), **New York City** (17) and **Jersey City** (6), opening on the city in your wedding details. Each has capacity, catering setup, setting, price notes, highlights and things to know, links to the venue and every source, and a photo (the venue's own preview image or a credited, freely licensed Wikimedia Commons photo, linked rather than copied). Filter by guest count, kind of venue, catering, great view, known for the food, outdoor space and budget, switch between a list and a **map**, and see an all-in estimate for your guest count (venues priced by minimum spend use whichever is higher, the minimum or the per-guest cost) using each city's sales tax and typical service charges (13% HST in Toronto, 8.875% in NYC, 6.625% in NJ), plus typical catering for bring-your-own venues. **Add to my options** brings a venue into your vendors ready to compare. Prices are starting estimates: confirm with each venue. The data is in `src/data/venues/`, one file per city.
- **Extras & experiences**: 43 ideas for the things guests remember: food stations (bubble tea, grazing table, oyster bar, late-night food truck, gelato, cotton candy), entertainment (claw machine, 360 booth, silent disco, henna, tarot), keepsakes (photo booth, audio guest book, perfume bar, live painter) and traditions (lion dance, dhol, tea ceremony, cold sparks). **For your hobbies**: pick your hobbies (watercolour, cooking, stationery & journaling, leathercraft & sewing) and get 16 ideas built around them, from live watercolour guest portraits and a recipe-card guest book to a wax-seal letter station and hand-stitched leather favours. Each idea has a cost range (mostly Toronto prices, with sources), lead time and tips. Hearting something you'd hire makes it a vendor under Extras & experiences; hearting something you'd make yourself adds a dated "Make: …" step to your plan.
- **Budget**: targets per category, based on typical US splits (you can change them), against what's committed and paid, plus a payment schedule.
- **Guests**: type in a whole list at once, one household per line ("Jane & John Smith", "Priya Patel +1", "The Nguyens: Minh, Lan, Bao Nguyen"), or import a CSV. Tracks side, group, A/B list, RSVP, meals, dietary needs, addresses, gifts and thank-you notes. Exports to CSV.
- **Seating**: round and long tables you can drag around. Drag guests or whole households onto tables, or let **Seat everyone** do a first pass that keeps households together. Prints a list per table and an A–Z escort card list.
- **Saves**: paste any link to save it with its photo, organized into boards. **Import from Magpie** reads a Magpie backup (Magpie board → Settings → Export backup). Collections of vendors become options you can compare; everything else becomes a board. Importing the same backup again updates instead of duplicating.
- **Day-of timeline**: start from a template for a 5pm ceremony and adjust it. Your booked vendors' contacts are listed below it. Printable.
- **Sharing** (optional, needs setup): choose parts of your plan or boards from Saves, and get an 8-digit PIN to send. Whoever types it at `#/shared` sees a view-only copy that keeps up with your changes. See [Sharing with a PIN](#sharing-with-a-pin).
- **Ask your planner** (optional): a chat that sees a summary of your plan, vendors, budget and guest numbers. On any vendor's page, **Paste a quote** has Claude read a vendor's email or proposal into the quote fields. Both need an Anthropic API key (Settings).

- **Separate events**: click the card at the top of the sidebar (or More on a phone) to switch events or add one: an engagement party, a shower, a second reception. Each has its own plan, budget, guests, vendors, seating and timeline. Parties get a shorter plan of 18 steps. You can copy a guest list from another event; the copies stay separate.

## Guided input

- **Add something** (the + button, or press **N** anywhere): save a link, add a vendor, log a quote, add guests, record RSVPs as they come in, add an expense, add a to-do.
- **Build your guest list step by step**: walks through each circle (immediate family, extended family, close friends, wider circle, work, family friends) for each of you, then shared friends, with a running count against your target. Guests are saved as you go.
- **Plan your budget step by step**: who's contributing, headcount (with a per-guest reality check), your top three priorities, then a split that gives those categories more. Every number stays editable.
- **On a call or tour?** On any vendor's page: the questions worth asking, one card at a time, then whether your date is open, the price, and how it felt. Everything lands on their page.
- **Saves**: drop pictures or paste a screenshot or link anywhere on the page.
- **Day-of**: change the ceremony time and the whole day moves with it.
- Celebrations when you book a vendor, finish a phase of the plan, get every RSVP in, or seat everyone.

## Your data

Every change is saved in the browser (IndexedDB) right away, then in each of these you have:

- **`data/` in this folder**, when Lovebird runs on your computer: one JSON file per event in `data/events/`, photos in `data/photos/`, and a copy of each event from each of the last 30 days in `data/history/`. Events you delete move to `data/deleted/`.
- **A folder you choose** (Chrome and Edge on a computer): `lovebird.json` with every event, and a `photos/` folder. Put it in iCloud Drive, Dropbox or Google Drive to back it up. After a restart, the browser may ask you to allow it again; the bottom of the sidebar says so.
- **Google**, once it's [set up](#google-sign-in): every event, on any device you sign in on, shared with whoever you invite.

When Lovebird starts, it loads whichever copy is newer. So clearing your browser, switching browsers, or a save that didn't go through doesn't lose anything. `data/` is in `.gitignore`: your details never go to GitHub. **Settings → Export backup** makes one JSON file with every event and photo.

Photos are shrunk to at most 1600px when saved (a 5 MB phone photo becomes a few hundred KB). Your API key and sharing key are kept in the browser only, never in files, backups or online.

What leaves your computer: if you sign in with Google, your events and photos go to your Firestore database; the parts you share with a PIN go to your PIN service, and stay there until you stop sharing; when you paste a link, the local server fetches that page and its photo; when you use the planner chat or Paste a quote, your message and a summary of your plan go to `api.anthropic.com`. The local server only answers Lovebird itself, not other websites open in the same browser.

## Google sign-in

Uses your own Firebase project; the free Spark plan is enough. In the [Firebase console](https://console.firebase.google.com):

1. **Authentication → Sign-in method**: turn on **Google**.
2. **Authentication → Settings → Authorized domains**: add `jkw2lo.github.io`, and check that `localhost` is there.
3. **Firestore Database**: create a database in production mode if there isn't one.
4. **Firestore Database → Rules**: paste in `firestore.rules`, put your own Google address in `mayCreate()`, and publish. Change the address in the console only, since this repository is public. If the project already has rules for other apps, keep them and add only the block between `Lovebird: start` and `Lovebird: end`, just inside `match /databases/{database}/documents {`.
5. **Project settings → Your apps**: add a web app if there isn't one, and copy its `firebaseConfig` object into `FIREBASE_CONFIG` in `src/config.js`. These values aren't secret.
6. Push to `main`. Then sign in under **Settings**, and give your partner access by their Google email.

Whoever you invite can see and change the whole event; only you can invite, remove people or delete it. You can both edit at once: changes to different things are combined, and if you both change the same thing, the later save wins. Only addresses in `mayCreate()` can save new events in your project, so add your partner's if they want to make their own. Data is stored readable in your Firestore database, like any Firebase app.

## Sharing with a PIN

Typing a PIN on another device needs somewhere online to look it up. That's a small service in `share-service/`, which you run on your own Cloudflare account (the free plan is enough). Until it's set up, sharing stays hidden.

1. Make a Cloudflare account, then in `share-service/` run `npx wrangler login` and `npx wrangler d1 create lovebird-share`. Paste the `database_id` it prints into `share-service/wrangler.toml`.
2. Create the tables: `npx wrangler d1 execute lovebird-share --remote --file=schema.sql`
3. Publish the service: `npx wrangler deploy`. Copy the `https://….workers.dev` address it prints into `src/config.js`.
4. Make a sharing key with `openssl rand -hex 32`, keep it in your password manager, and give it to the service: `npx wrangler secret put OWNER_KEY`
5. Push to `main`, open **Sharing** in Lovebird, and enter the key.

How it's protected: only your sharing key can publish. PINs are 8 random digits. A visitor gets 10 wrong tries an hour, and everyone together gets 200, so guessing one isn't practical (someone guessing on purpose could lock others out for an hour). Anyone who has the PIN can see that share, so use **New PIN** or **Stop sharing** if one gets around. Shared copies are stored unencrypted in your Cloudflare database. Updates go out while Lovebird is open on the device where you plan.

To try it without an account: `OWNER_KEY=$(openssl rand -hex 32) node share-service/local.js` (needs a recent Node), with `VITE_SHARE_API=http://127.0.0.1:5191` in `.env.local`.

## Code

```
src/
  data/plan.js         the roadmap: phases, steps, timing, advice
  data/categories.js   vendor kinds, budget splits, compare fields, questions
  data/emails.js       first-email wording for each kind of vendor
  data/dayof.js        day-of timeline template
  data/extras.js       extras & experiences ideas
  data/venues/         researched venues, one file per city, plus coords.js for the map
  data/party.js        the shorter plan, budget split and timeline for other events
  lib/store.js         every event (immer), saved to IndexedDB and data/, with migrations
  lib/events.js        making a new event, copying a guest list
  lib/folder.js        saving to a folder you choose
  lib/backup.js        the JSON file format, export and restore
  lib/cloudSync.js     keeps events in step with the online copy
  lib/cloudFirebase.js Google sign-in and Firestore
  lib/merge.js         combines two people's edits
  lib/actions.js       shared changes with Undo (finish a step, delete, unbook)
  lib/photos.js        photo shrinking and disk mirroring
  lib/derive.js        due dates, what's next, budget and guest totals
  lib/emails.js        vendor email drafts
  lib/share.js         what each shared part contains, field by field
  lib/shareSync.js     keeps shared copies up to date
  lib/magpie.js        Magpie backup import
  lib/ai.js            planner chat and quote reading (Claude)
  lib/guests.js        guest list parsing and CSV
  views/               one file per page
share-service/         the PIN service (Cloudflare Worker), and a local version to try
firestore.rules        who can open and change events online
test/                  tests for merging and online saving (npm test), with a stand-in for Firebase
server/storage.js      saves events and photos to data/
vite.config.js         dev server, plus /api/unfurl and /api/image for link previews
```
