# Next Stop

**A placement drive tracker for final-year students.** It shows what is coming next, which drives you are eligible for, and how far you have got with each company.

<a href="https://dharshiniaiml.github.io/next-stop/"><img src="assets/preview.gif" width="100%" alt="Moving a CGPA slider opens more companies, then a card is dragged across a board. Open the live app."></a>

<p align="center"><a href="https://dharshiniaiml.github.io/next-stop/"><img src="assets/open-demo.svg" height="52" alt="Open the dashboard"></a></p>

## Things to try

1. Drag the CGPA slider from 7.5 to 8.5 and watch more companies open.
2. Click a bar in **How far your drives got** to see those companies.
3. Pick a day in the calendar and add a drive on it.
4. Open the board and drag a card to another stage, then press **Undo**.

Built with plain JavaScript, HTML and CSS. The app itself has no framework, no build step and no dependencies.

## What it does

- **Dashboard:** key figures, a progress funnel, a month calendar, sectors, tasks, and a slider that shows which drives each CGPA opens. Each bar and figure opens the matching drives.
- **Next stop sign:** the nearest date across all drives, with the preparation tasks still open.
- **List and board:** the same drives grouped by date, or in columns you can drag between.
- **Eligibility:** compares your CGPA and backlogs with each company's cut-off and gives the reason.
- **Search and filters:** kept in the web address, so a refresh keeps your view.
- **Undo and redo:** the last 50 changes to drives, including deletes.
- **Saved on your device:** drives stay after a refresh, open without internet, and can be backed up to a file.
- **Keyboard:** press `?` in the app for all shortcuts, or `Ctrl K` for the command menu.

The first visit shows example entries. The company names are real, but every date, package, cut-off and result is made up. This project is not connected with any of those companies.

## Run it

```bash
python3 -m http.server 8080     # then open http://localhost:8080
npm test                        # rules and storage, needs only Node.js
npm install && npx playwright install chromium
npm run test:browser            # the real app in Chrome
```

## How it works

```mermaid
flowchart LR
  A[Click or key] --> B[app.js]
  B --> C[store.js: commit]
  C --> D[views.js: HTML text]
  D --> E[morph.js: change only what differs]
  C --> F[db.js: IndexedDB]
  F -- save failed --> C
```

| File | Job |
|---|---|
| `js/logic.js` | Rules: dates, form checks, eligibility, search, grouping, backups |
| `js/store.js` | The only place drives change. Handles undo, redo and rollback |
| `js/db.js` | Reads and writes IndexedDB |
| `js/views.js` | Turns data into HTML text |
| `js/dashboard.js` | The dashboard panels |
| `js/companies.js` | Company and sector names suggested while typing |
| `js/morph.js` | Updates the page without losing focus or typed text |
| `js/app.js` | Connects clicks, keys, dialogs and drag and drop |
| `sw.js` | Keeps a copy of the app for offline use |

**One path for every change.** `commit()` stores the old and new version of each record, shows the change at once, then saves it. If saving fails, the old version comes back and the user is told.

**Deletes can be undone.** A deleted drive is marked with `deletedAt` and removed from storage the next time the app opens.

**Dragging changes one record.** A moved card gets an `order` halfway between its neighbours.

**Typed text is never run as code.** All user text passes through `esc()`, and only `http` and `https` links are accepted.

## Limits

- Data stays in one browser. There is no account or sync between devices.
- Eligibility covers CGPA and backlogs only, not branch or year.
- Dragging does not work on touch screens. The stage menu on each card does the same job.

## AI use

Claude helped build this project. See [AI_USAGE.md](AI_USAGE.md).
