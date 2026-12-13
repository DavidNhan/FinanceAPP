# Ledger

Ledger is a personal budget planner with monthly and yearly reports. It keeps income, expenses, planned items, and spending limits in your browser using IndexedDB. Each ledger uses one currency.

## Plan a budget

- Use **Add income** or **Add expense** for money that has moved. Check **Repeat monthly** when entering your usual pay or a regular bill to record the first transaction and schedule the following months.
- Use **Planned items** to plan income and expenses before they happen. Set monthly repeats for fixed items, yearly repeats for annual bills, or one time for an occasional item. Dates such as the 31st fall on the last day of shorter months. Set a final month when a recurring item ends.
- Use **Record all due** when the listed money has moved. Review **Possible match** items and link an existing transaction to keep the ledger accurate. Use **Skip** for an occurrence that won’t happen that month. A future plan contributes to the budget and becomes an actual transaction when recorded.
- Use **Set spending limit** for a category. Set a monthly baseline or override it for one month. Scheduled bills count toward the category limit. If they exceed it, the budget uses the full scheduled amount and flags the limit.
- Switch **Month** and **Year** to review planned income, planned spending, actual cash flow, and remaining category budgets. The annual plan adds the 12 months, including one-time and yearly items.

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
```

The browser check runs the built app beneath a Pages-style subpath. Set `FINANCE_BROWSER_PATH` to an existing compatible browser executable, or set `FINANCE_BROWSER` to `firefox` or `webkit` after installing that engine with Playwright. For a local preview of the production build, run `npm run preview`. Use the same localhost address and port to keep using the same browser ledger.

## Publish on GitHub Pages

On the target repository, open **Settings → Pages → Build and deployment** and select **GitHub Actions**. Push the project to `main` or run **Verify and deploy Finance App** manually from `main`. The workflow runs the checks and publishes `dist`. Relative asset URLs support a project site or a root site. Use the same HTTPS URL over time so your browser opens the same ledger.

## Back up and restore

Use **Settings → Download backup** to save a complete JSON copy, including plans and limits. The file contains your transaction details in plain text. Store it in a protected location. To move to another browser or recover the ledger, choose the file in **Settings**, review the preview, and select **Restore ledger**. Restoring replaces the ledger in the current browser. Backups from the original tracker still restore, and historical adjustments retain their effect on totals.

[Project plan](FINANCE_APP_PLAN.md)
