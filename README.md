# Troop 40 Website

The website for Troop 40, Rockville Centre, NY. It's plain HTML, CSS and JavaScript, hosted free on GitHub Pages.

Events, photos and the home page slideshow are managed with **[Pages CMS](https://app.pagescms.org)**, a free website that gives you simple forms instead of code. Every save updates the live site about a minute later.

## Adding events and photos

1. Go to **https://app.pagescms.org** and sign in with GitHub.
2. Open the **troop40** repo.

**Add an upcoming event:** **Events** > **Add an entry**. Fill in the name, type, date, times, location and details, then **Save**.
- Leave *Start time* blank for all-day events such as campouts.
- Fill in *Last day* only for multi-day trips.
- The event appears on the Calendar page, on the home page's "Coming Up" list, and in the calendar families subscribe to.

**After an event:** open it again, upload **Photos** and write a short **Recap**, then **Save**. Once the event's date has passed it moves to the **Past Events** page automatically, with its photos as a slideshow. The first photo is the cover: it is the one shown in the "What We Do" strip on the home page.

**Change the home page slideshow:** **Home page slideshow** > add or remove photos > **Save**. Wide (landscape) photos look best.

Photos can come straight from a phone. On each save, the site automatically shrinks large photos and removes their hidden location (GPS) data.

**Youth Protection:** use first names only, and post photos only of scouts whose parents have given permission.

To let other leaders help, add them on GitHub (repo **Settings > Collaborators**). They'll need a free GitHub account.

## One-time setup

1. GitHub: repo **Settings > Pages > Build and deployment > Source: GitHub Actions**.
2. **Actions** tab > **Build and deploy site** > **Run workflow** (only needed the first time).
3. The site is live at `https://dillpatrick1209.github.io/troop40/`.

## How it works

```
content/events/*.json     One file per event (written by Pages CMS)
content/slideshow.json    Home page slideshow photos (written by Pages CMS)
images/uploads/           Uploaded photos
.pages.yml                The Pages CMS forms (fields, labels, photo folder)
scripts/build.py          Turns content/ into the files the site reads
.github/workflows/deploy.yml  Runs the build and publishes the site on every save

index.html        Home page (slideshow + next 3 events)
events.html       Calendar: month view, upcoming events, subscribe links
past-events.html  Past events with photo slideshows
about.html        Troop history + adult leaders
join.html         How to join, parent FAQ, contact
css/styles.css    All styling (colors are at the top)
js/main.js        Calendar, galleries, slideshow, mobile menu
```

The build creates these (they aren't saved in the repo): `data/events.json`, `data/slideshow.json`, `calendar.ics` (the subscribable calendar feed), `data/ics/` (one "add to calendar" file per event) and `images/thumbs/` (small gallery copies of photos).

**Preview on your computer:** run `python3 scripts/build.py`, then in VS Code right-click `index.html` > "Open with Live Server". (Optional: `pip install pillow` first, so the build also makes thumbnails.)

**Pull before you edit locally.** Pages CMS saves straight to GitHub, so in VS Code click **Sync Changes** before making your own edits.

## Still to fill in

Search and replace this across the pages (VS Code: Cmd + Shift + H):

| Placeholder           | Replace with     |
|-----------------------|------------------|
| `troop40@example.com` | your troop email |

Also fill in the Eagle Scout count (`XX`) on the About page. Replace the three sample events (Winter Campout, Food Drive, Court of Honor) in Pages CMS.

**Scout Law descriptions.** Each trait on the About page shows a short description when clicked. In `about.html`, search for `PLACEHOLDER` and replace each of the 12 lines with your own words. Keep the text inside its `<p class="trait-desc" hidden>` tag.

## Sign-up form (Join page)

The sign-up form on the Join page emails each sign-up to the troop through [Formspree](https://formspree.io) (free for 50 sign-ups a month). One-time setup:

1. Go to formspree.io and create a free account with the troop email address, then confirm the email.
2. Click **New Form**, name it "Troop 40 sign-ups" and send submissions to the troop email.
3. Copy the form's endpoint: it looks like `https://formspree.io/f/abcdwxyz`.
4. In `join.html`, search for `YOUR_FORM_ID` and replace it with the ID part (`abcdwxyz`). Commit and push.

Until this is done, the form shows a message asking people to email the troop instead. Sign-ups include youth names, phone numbers and addresses, so send them only to a troop leader's email and don't forward them around.

## Custom domain (later)

1. Buy the domain from any registrar.
2. GitHub: **Settings > Pages > Custom domain**, enter `www.yourtroop.org`, Save.
3. At your registrar's DNS settings add:
   - `CNAME` record: `www` → `dillpatrick1209.github.io`
   - Four `A` records for `@` (the bare domain):
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
4. Wait for DNS (minutes to a few hours), then tick **Enforce HTTPS** on the Pages settings page.

Recommended: verify the domain under your GitHub account settings (Pages > Add a verified domain) to prevent domain takeover.

## Scout-safety and branding notes

- Follow Youth Protection guidelines: don't post scouts' full names, home addresses or schools; use first names only and get parent permission for photos.
- The official Scouting America logos and fleur-de-lis are trademarks. Check your council's brand guidelines before adding them.
- Use a shared troop email rather than a leader's personal one.
- Consider a GitHub organization for the troop (e.g. `troop40-scouts`) so the site survives leader turnover.
