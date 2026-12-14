# Ledger

Ledger is a personal budget planner with monthly and yearly reports. Each ledger uses one currency. The private hosted edition syncs, and the GitHub Pages edition keeps a local ledger using IndexedDB.

## Plan a budget

- Use **Add income** or **Add expense** for money that has moved. Check **Repeat monthly** when entering your usual pay or a regular bill to record the first transaction and schedule the following months.
- Use **Planned items** to plan income and expenses before they happen. Set monthly repeats for fixed items, yearly repeats for annual bills, or one time for an occasional item. Dates such as the 31st fall on the last day of shorter months. Set a final month when a recurring item ends.
- Edit a monthly planned item and change **Monthly payment day** (1–31) to move its unrecorded occurrences, even after earlier payments were recorded. Existing transactions keep their dates. To change one recorded date, edit that transaction.
- Use **Record all due** when the listed money has moved. Review **Possible match** items and link an existing transaction to keep the ledger accurate. Use **Skip** for an occurrence that won’t happen that month. A future plan contributes to the budget and becomes an actual transaction when recorded.
- Use **Set spending limit** for a category. Set a monthly baseline or override it for one month. Scheduled bills count toward the category limit. If they exceed it, the budget uses the full scheduled amount and flags the limit.
- Switch **Month** and **Year** to review planned income, planned spending, actual cash flow, and remaining category budgets. The annual plan adds the 12 months, including one-time and yearly items.

## Use the private synced ledger

Open [the private Ledger site](https://ledger-finance-preview.wiseagate10.chatgpt.site/) and sign in with your ChatGPT account. Set a separate ledger passphrase. The browser encrypts the ledger before sending it to the private server and keeps the passphrase and key in memory while unlocked. Use the same account and passphrase on each device. Keep the passphrase somewhere safe because it cannot be recovered.

Each save waits for confirmation from the server. Other open, unlocked copies check for updates periodically and when you return to the tab. If two devices edit the same revision, the first confirmed save wins and the other device refreshes before accepting a retry. A connection is required to save.

To move entries from GitHub Pages, choose **Open browser ledger to export** in the browser where you originally entered them, then select **Download backup** in Settings. Unlock the private site, choose the backup in **Settings**, and select **Restore ledger**. The restore replaces the private ledger with that snapshot. The private site can also copy an older ledger stored in the same browser at that private address during setup.

The currency list and decimal precision come from a bundled ISO 4217 snapshot so that a backup has the same meaning across browsers. [SIX currency data](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html)

## Run locally

Use Node.js 24 or newer.

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. In Windows PowerShell, use `npm.cmd` if script execution is disabled.

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run test:features-browser
```

Build and exercise the private server edition locally with `npm run build:sync` and `npm run test:sync-browser`. The server build at `dist-sync/server/index.js` includes the compiled frontend and the authenticated sync endpoint. For Sites deployment, place this file in the selected Site checkout at `dist/server/index.js`, copy `drizzle/` for the D1 migrations, and set the hosting manifest’s `d1` binding to `DB`. The Site uses the platform sign-in gate and checks the signed-in owner for every ledger API request. [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)

The browser check runs the built app beneath a Pages-style subpath. Set `FINANCE_BROWSER_PATH` to an existing compatible browser executable, or set `FINANCE_BROWSER` to `firefox` or `webkit` after installing that engine with Playwright. For a local preview of the production build, run `npm run preview`. Use the same localhost address and port to keep using the same browser ledger.

On Windows with Microsoft Excel installed, run `powershell -NoProfile -ExecutionPolicy Bypass -File tests/excel-native.ps1` to verify export formulas and charts in Excel itself. This creates fictional workbooks in `test-results`, checks edits and inserted rows in a hidden Excel instance, and closes them without saving changes.

## Publish on GitHub Pages

On the target repository, open **Settings → Pages → Build and deployment** and select **GitHub Actions**. Push the project to `main` or run **Verify and deploy Finance App** manually from `main`. The workflow runs the checks and publishes `dist`. Relative asset URLs support a project site or a root site. Use the same HTTPS URL over time so your browser opens the same ledger.

## Back up and restore

Use **Settings → Download backup** to save a complete JSON copy, including plans and limits. The file contains your transaction details in plain text. Store it in a protected location. Choose the file in **Settings**, review the preview, and select **Restore ledger** to replace the current ledger. Backups from the original tracker still restore, and historical adjustments retain their effect on totals.

## Excel export and language

In **Settings → Excel export**, select the final planning year and click **Download Excel**. The workbook has one sheet per year starting at 2027, with January through December stacked vertically. All recorded years are included, even outside the selected planning horizon; older years appear after the main sheets. Each month includes actual entries, outstanding plans, spending limits, formula totals and a chart. Recorded and planned amounts are kept separate.

Edit the blue amounts and use **Actual** or **Planned** in the Status column. Use the spare input rows or insert rows inside the relevant monthly table; formulas, totals and charts update in Excel. To move an entry between months, move it into the destination month's table. Green cells contain formulas. Excel edits stay in that file and are not imported back into the app; use JSON for full backups and restores.

Choose **Settings → Language → Deutsch / English** to change the app and export language. The preference persists in this browser and reloads the app. German uses Swiss date and number formatting. Your category names, descriptions and notes are preserved.

[Project plan](FINANCE_APP_PLAN.md)
