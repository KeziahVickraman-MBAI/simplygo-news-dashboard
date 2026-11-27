# Transport news watch

A dashboard for the daily Straits Times transport check. It shows each day's top stories, puts SimplyGo mentions first, and tags stories that mention other transport apps (Grab, Gojek, TADA, Charge+, and others).

The dashboard is a static page hosted on GitHub Pages. Each daily report email is saved as a text file in `reports/`. Whenever a file is added, a GitHub Action turns the reports into `data/reports.json` and republishes the page.

```
reports/2026-11-27.txt  ──►  GitHub Action (scripts/parse_reports.py)  ──►  data/reports.json  ──►  dashboard
```

## Put it online (about 5 minutes)

1. Create a new repository on GitHub, for example `simplygo-news-dashboard`.
2. Upload everything in this folder, including the hidden `.github` folder. Easiest way: on the new repo page choose **uploading an existing file** and drag the folder contents in. (If `.github` doesn't upload, create `.github/workflows/deploy.yml` with **Add file > Create new file** and paste its contents.)
3. Go to **Settings > Pages** and under **Build and deployment > Source**, choose **GitHub Actions**.
4. Open the **Actions** tab. The "Build and deploy dashboard" run will finish in about a minute and show the page link, usually `https://YOUR_USERNAME.github.io/simplygo-news-dashboard/`.

Note: on a free GitHub plan, Pages needs a public repository, which means the dashboard is public. Use a paid plan with a private repo if it should stay internal.

## Add a new day's report

Name the file after the report date, `reports/YYYY-MM-DD.txt`, and paste in the email. A raw copy-paste of the whole Gmail page also works, because the parser skips Gmail's menus and buttons. Pick whichever option suits you:

- **By hand:** in the repo, open `reports/`, choose **Add file > Create new file**, name it `2026-11-28.txt`, paste the email, and commit. The dashboard updates a minute later.
- **Automatically from Gmail:** use `automation/gmail-to-github.gs`. It runs in Google Apps Script, finds the report emails every hour, and saves each one into `reports/`. Setup steps are at the top of the file. It needs a fine-grained GitHub token limited to this repository with "Contents: Read and write".
- **Straight from Muse (or any automation tool):** if the tool can call a web API, have it create the file through GitHub's contents API instead of sending an email:

  ```
  PUT https://api.github.com/repos/OWNER/REPO/contents/reports/2026-11-28.txt
  Authorization: Bearer <token>
  { "message": "Add report 2026-11-28", "content": "<email text, base64-encoded>" }
  ```

## Report format the parser expects

The format of the current emails:

```
ST Transport — SimplyGo — Top 10 — Friday 27 November 2026
Checked: ...
Coverage: ...

SIMPLYGO HIGHLIGHT
1. Title
Date: ...
Link: https://...
SimplyGo: Yes — what the article says about SimplyGo

TOP 10
1. Title
Date: ...
Link: https://...
Summary: ...
SimplyGo: Yes — see highlight above.   (or "No.")

Notes: ...
```

Lines can wrap anywhere; the parser joins them back up. If the Action log says `no stories found`, the email format has changed and `scripts/parse_reports.py` needs a small update.

## Track more apps

Edit `data/apps.json`. Each entry has a display name and the words to look for:

```json
{ "id": "zig", "name": "CDG Zig", "category": "Ride-hailing", "keywords": ["CDG Zig", "Zig app"] }
```

Add `"case_sensitive": true` for names that are also common words (like `Grab`). Committing the change rebuilds the dashboard and re-tags every past report.

## Preview on your computer

```
python3 scripts/parse_reports.py
python3 -m http.server
```

Then open http://localhost:8000. Opening `index.html` directly won't work, because browsers block loading the data file that way.

## Using the dashboard

- The line on the left has one stop per daily check. A green stop means SimplyGo was mentioned; an amber ring means other apps only.
- **All SimplyGo mentions** lists every SimplyGo story once, with the first and latest day it appeared.
- The chips above the stories filter by SimplyGo, other apps, or a single app.
- Search looks across every report.
- Each day has its own link (for example `#2026-11-27`), so you can send a colleague a specific day.
