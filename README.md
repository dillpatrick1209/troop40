# Troop 40 Website

A simple static website (plain HTML + CSS, no build step) hosted free on GitHub Pages.

## Files

```
index.html     Home page
about.html     Troop history + adult leaders
events.html    Upcoming events (optional Google Calendar embed)
join.html      How to join + contact
css/styles.css All styling (colors are at the top)
js/main.js     Mobile menu + footer year
images/        Put photos here (add hero.jpg for the home page banner)
```

## 1. Customize

Troop number (40), town (Rockville Centre, NY) and council (Theodore Roosevelt Council) are already filled in. Search and replace the remaining placeholders across all files (in VS Code: Ctrl/Cmd + Shift + H):

| Placeholder                    | Replace with            |
|--------------------------------|-------------------------|
| `Your Chartered Organization`  | your charter org        |
| `troop40@example.com`          | your troop email        |
| `Your Meeting Place, 123 Main Street` | your meeting location |

Then edit the text on each page. Add a wide photo named `images/hero.jpg` for the home-page banner.

Preview locally: in VS Code install the "Live Server" extension, right-click `index.html` > "Open with Live Server".

## 2. Publish on GitHub Pages

```bash
git init
git add .
git commit -m "Initial troop website"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/troop40.git
git push -u origin main
```

(Create the empty repo on github.com first: New repository > name it e.g. `troop40` > Public.)

Then on GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch > Branch: main / (root) > Save.**

After a minute the site is live at `https://YOUR-USERNAME.github.io/troop40/`.

Tip: if you create a GitHub organization for the troop (e.g. `troop40-scouts`) instead of using your personal account, other leaders can help maintain it and the site survives leader turnover.

## 3. Add your custom domain (later)

1. Buy the domain from any registrar.
2. GitHub: **Settings > Pages > Custom domain**, enter `www.yourtroop.org`, Save. (This creates a `CNAME` file in the repo; keep it.)
3. At your registrar's DNS settings add:
   - `CNAME` record: `www` → `YOUR-USERNAME.github.io`
   - Four `A` records for `@` (the bare domain):
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
4. Wait for DNS (minutes to a few hours), then tick **Enforce HTTPS** on the Pages settings page.

Recommended: verify the domain under your GitHub account settings (Pages > Add a verified domain) to prevent domain takeover.

## Scout-safety and branding notes

- Follow Youth Protection guidelines: don't post scouts' full names, home addresses or schools; use first names only and get parent permission for photos.
- The official Scouting America logos and fleur-de-lis are trademarks. Check your council's brand guidelines before adding them.
- Use a shared troop email rather than a leader's personal one.
