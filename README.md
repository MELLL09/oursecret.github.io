# A Secret Place for Us

Private two-person site: a letter, a polaroid memory scrapbook, and a day counter. Sign-in, data and photos live in Supabase (free plan), so both phones see the same things.

## Files
- `index.html`, `styles.css`, `scrapbook.css`, `intro.css`: pages and look
- `script.js` (letter, date), `scrapbook.js` (memories, timeline), `intro.js` (welcome animation), `lock.js` (sign-in)
- `config.js`: Supabase URL, publishable key, the two sign-in emails
- `supabase-setup.sql`: tables, locks (RLS), private photo bucket

## Set up
1. Supabase: Authentication -> Add user `us.littleplace@example.com` (any made-up email), password = your shared passcode (min 6 characters), Auto Confirm ON. Turn off new sign-ups.
2. SQL Editor: run `supabase-setup.sql`.
3. `config.js` already has that email. If you used another email, change it there too. The site shows only a passcode box; the passcode is the account's password.
4. Open with VS Code Live Server, or host on Netlify / Cloudflare Pages.

## Memories and Our Story
One Memories page holds the polaroid gallery. Pick a month (or All months), then **Download story** saves a timeline page of those memories as one `.html` file, photos included, that opens on any device.

## Photos and monthly archive
- Upload JPG, JPEG or PNG. The **original file is stored untouched** in the private bucket. A small WebP thumbnail is made for fast loading. Older photos without a thumbnail still work.
- Pick a month, then **Download Monthly Memories** saves `Our-Story-November-2026.zip` with `Our-Story.html` (the story page, open it after unzipping), a `Photos` folder with every original image as its own file, and `memories.json` (title, date, description, category, photo filenames). Months come from each memory's own date. Downloading never changes or deletes anything. "All months" saves everything.
- **Save as picture** draws the month as the Our Story page and saves it as a PNG (several PNGs if the month is long). It uses small previews, so it is for sharing, not for keeping originals. Pick a month first.
- Each photo also has a ⬇ button to download its original.
- If you ran the setup before this update, run `supabase-upgrade.sql` once.
- Free Supabase storage is 1 GB. Originals are bigger than before, so download a ZIP now and then, and delete what you no longer need.

## Installable app (PWA) and sharing
The site is an installable app: `manifest.webmanifest`, `sw.js` (service worker), `offline.html`, `pwa.js` and the `icons/` folder. App files load fresh when online and fall back to saved copies offline. Login, database and photos always go to Supabase and are never cached by the app.
Needs HTTPS to install. Host it free on GitHub Pages: put the site files at the top of a public repo, then Settings, Pages, Deploy from a branch, main, / (root). Send the link it gives you. On Android, Chrome offers Install. On iPhone, open the link in Safari, Share, Add to Home Screen. The footer also has an **Install app** button.

## The proposal
On a first visit on each device, before the passcode, a screen asks "Will you be my girlfriend?". **Yes** saves the answer on that device, plays a little heart burst, then shows the passcode box. **No** only says "Try again" (Yes grows a bit each time). Files: `proposal.js`, `proposal.css`, the `#proposal` section and a tiny script in the head of `index.html`. To see it again while testing, run `localStorage.removeItem("lpfu-proposal")` in the browser console and refresh, or open the site in a private window.

## Safety
- Only the publishable key goes in `config.js`. Never put `sb_secret_...` anywhere in the site.
- Access is enforced by database rules, so only the two accounts can read or write.
- Free projects pause after a week of no activity; open the site now and then.

## Home: A Memory for Today
Under the letter, the home page shows one saved memory with its photo, date and caption, and a link into Our Little Memories. If a memory happened on today's date in an earlier year, that one is shown ("3 years ago today"). Otherwise a random one is picked. The pick stays the same all day.

## Someday, With You (bucket list)
Separate page in the menu. Add, edit, delete and tick off wishes, each with a title, description, optional photo and completion date, shown as scrapbook cards with a progress bar. Both of us share the same list. Run `supabase-bucket.sql` once in Supabase first. Bucket photos are resized to 1400 px (they are not the memory archive).
