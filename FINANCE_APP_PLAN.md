# Personal Finance Tracker Plan

This document records the tracker architecture and current implementation. The app includes recurring plans, monthly spending limits, annual forecasts, editable Excel exports, and English/German interfaces. [Current budget planner guide](README.md#plan-a-budget)

## Completed update — 14 December 2026

- [x] **Excel download:** Settings exports a native `.xlsx` locally, with no external export service. One worksheet per year starts at 2027; January is at the top and February through December follow vertically. The planning horizon is selectable (2027–2100). Every year containing recorded entries is also included; pre-2027 history is appended after the main sheets so no recorded history is lost.
- [x] **Complete monthly detail:** Include recorded income, expenses, refunds, dates, categories, descriptions and notes, plus unrecorded, non-skipped planned occurrences and applicable category spending limits. Recorded plans appear only once in the actual figures. Actual and planned totals stay separate.
- [x] **Editable formulas:** Monthly Excel tables include spare input rows, calculated net amounts, formula-based actual/planned totals, and a linked annual actual summary. Insert rows inside a monthly table to expand its formulas and totals. Status dropdowns distinguish Actual/Planned (Gebucht/Geplant). The table section determines the month; moving an entry to another month means moving its row to that month's table.
- [x] **Colour and monthly charts:** Coloured headings, striped tables, blue editable amounts, green calculated totals, readable dates/currency, frozen headings, and 12 native charts per year. Each chart reads formula cells for actual income, spending after refunds and net cash flow, and updates when input amounts change.
- [x] **Deutsch / English:** Settings offers a persistent language selection for this browser. Navigation, forms, status messages, validation, accessibility labels, dates, currency formatting and Excel labels follow the selection. German uses Swiss German formatting; English retains an English browser locale where available. Changing language reloads the app. Existing category names, descriptions and notes remain user data.
- [x] **Editable monthly payment dates:** Planned items expose a payment day from 1 to 31, including plans with recorded transactions. Changes apply to unrecorded occurrences; shorter months clamp to month-end. Recorded transaction dates, occurrence keys, and skipped-month choices remain intact. Recorded entries can still be edited individually from Transactions or View entry.
- [x] **Backward compatibility:** Optional `paymentDay` is validated and preserved by existing version-2 JSON backups and encrypted sync. Older schedules continue to derive the payment day from `firstDate`. The original first date and other contractual fields remain locked once a plan has recorded entries.
- [x] **Verification:** Unit coverage includes export content, formulas, historical years, translations, currency precision, backup round trips and date boundaries. Browser checks cover downloads, language persistence, translated errors, mobile layout, date changes and preserved records. Native Microsoft Excel checks confirm recalculation after edits, live chart values, inserted table-row formulas and no formula errors.

Excel files are editable reports, not app backups: editing one does not write changes back to the app. JSON remains the complete recovery format. Releases deploy the browser edition through GitHub Pages and the encrypted server edition through the existing private Ledger Site, preserving its access policy and database binding.

Build a single-user web app for recording earnings and spending, reviewing any calendar month or year, and backing up the complete transaction history. Use manual entry and one currency per ledger for the first release. The core workflow is to enter a transaction, see it reflected in the right period, and recover the same history from a backup.

## Hosting and architecture

GitHub Pages can host the app. Use Vite, React, and TypeScript to build static files, and publish the build through GitHub Actions. Treat the published app and its assets as public. Run reports, imports, and exports in the browser, and keep the ledger in IndexedDB. [GitHub Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Vite deployment guide](https://vite.dev/guide/static-deploy.html)

Keep the calculation and validation rules in plain TypeScript modules. Put IndexedDB access behind a storage module so screens use the same save and query functions. Derive reports from the ledger through one calculation module so the monthly view, annual view, and report drill-downs agree.

## Screens and workflows

| Screen | What it supports |
| --- | --- |
| Dashboard | Open on the current month. Switch between months and years, jump to the current period, and browse recorded periods. Show income, spending after refunds, and net cash flow. Show spending by category and, in the year view, a 12-month breakdown. Select a month or category to inspect the underlying entries. |
| Transactions | Add, edit, or delete an income, expense, or refund. Capture the date, amount, category, and optional description or note. Search text and filter by date, type, and category. Sort newest first with a stable tie-breaker for entries on the same date. Confirm deletion and keep form values available after a failed save. |
| Categories | Start with editable suggestions such as Salary, Groceries, Housing, and Transport. Rename or archive categories while preserving their history. Use separate income and spending categories, with spending categories available for refunds. |
| Settings and backups | Choose English or Deutsch, select the Excel planning horizon and download an editable yearly workbook. Choose the ledger currency during setup, display the formatting locale, download a full JSON backup, and preview a backup before restoring it. Offer a clearly labeled reset with confirmation and a backup option. |

Use a layout that works on phones and desktops with keyboard navigation, visible focus, labeled controls, and errors attached to their fields. Show the same figures in text or a table whenever a chart is used. Use text and signs alongside color to distinguish positive and negative values. Give an empty period a zero summary and a direct way to add its first entry. Target WCAG 2.2 AA. [W3C WCAG quick reference](https://www.w3.org/WAI/WCAG22/quickref/)

## Data model

| Record | Fields and rules |
| --- | --- |
| Transaction | `id` as a generated UUID, `date` as `YYYY-MM-DD`, `kind` as `income`, `expense`, or `refund`, `amountMinor` as a positive safe integer, and `categoryId` as a required reference. Include optional `description` and `note` plus UTC `createdAt` and `updatedAt` timestamps. |
| Category | `id`, `name`, `kind` as `income` or `spending`, and `archived`. Trim names and reject case-insensitive duplicates within each kind. Keep IDs and kinds stable. Archived categories remain filterable and can stay on existing entries. Show active categories for new assignments. |
| Settings | An ISO 4217 `currency` chosen before the first entry. Lock the selected currency whenever the ledger contains entries. |
| Language preference | Browser-local `ledger-language` (`en` or `de`), independent of financial data and currency. |
| Recurring schedule | Monthly, yearly or one-time schedule with stable ID, first date, optional final month and skipped months. Optional `paymentDay` (integer 1–31) overrides the day for monthly occurrences without rewriting posted transactions. |
| Storage metadata | Version the IndexedDB schema and track a local ledger revision that changes after each successful write. Index transaction date for period queries. |
| Backup | A versioned JSON file with an export timestamp, currency settings, categories including archived ones, and every transaction. Keep the backup format version independent of the database schema version. |

Validate every write and restore. Require a real calendar date, a valid amount and kind, and a compatible category. Bound text lengths and import size, and report invalid fields in plain language. Parse amounts from decimal text using the locale’s decimal separator, omitting grouping separators in the input. Reject extra fractional digits, zero, signs, scientific notation, and values outside the supported range. Use the selected currency’s minor-unit precision, such as `1050` for CHF 10.50 or `1050` for JPY 1,050. Sum with `BigInt` and format through integer-aware currency formatting so totals retain their precision. Store transaction dates as calendar dates so a change in time zone cannot move an entry to a different month.

## Reporting rules

- **Income** is the sum of income entries in the selected period.
- **Gross expenses** are the sum of expense entries in the period. **Refunds** are recorded as positive amounts in the spending category they offset, on the date the money was returned.
- **Spending after refunds** equals gross expenses minus refunds. **Net cash flow** equals income minus spending after refunds. A refund-heavy month can have negative spending. Show gross expenses and refunds in the breakdown so that result is explainable.
- Use the same rules for the month, year, and category breakdowns. Monthly ranges run from the first day of the selected month up to the first day of the next month, with the end date excluded. Annual ranges use calendar years and the same rule. Include all 12 months in the annual breakdown, with zeros for months without entries.
- Record purchases once, using the date they were made. Keep movements between your own accounts, including a card payment that settles already recorded purchases, outside the income and spending totals.

### Calculation example

In December 2026, record CHF 4,000.00 of income and CHF 1,250.75 of expenses. Record a CHF 25.75 refund in January 2027 for one of those purchases. With no other entries, the dashboard should show these figures.

| Period | Income | Gross expenses | Refunds | Spending after refunds | Net cash flow |
| --- | ---: | ---: | ---: | ---: | ---: |
| December 2026 and full year 2026 | 4,000.00 | 1,250.75 | 0.00 | 1,250.75 | 2,749.25 |
| January 2027 and full year 2027 | 0.00 | 0.00 | 25.75 | −25.75 | 25.75 |

## Planned functions

| Module | Functions and responsibilities |
| --- | --- |
| Money and dates | `parseAmountToMinor(text, currency, locale)` validates decimal input. `formatMoney(amountMinor, currency, locale)` renders exact amounts. `getPeriodRange(period)` produces inclusive start and exclusive end dates for queries. |
| Ledger | `createTransaction(input, expectedRevision)`, `updateTransaction(id, input, expectedRevision)`, and `deleteTransaction(id, expectedRevision)` validate and save changes. `listTransactions(filters)` queries a date range and applies search and category filters. |
| Categories | `listCategories()`, `createCategory(input, expectedRevision)`, `renameCategory(id, name, expectedRevision)`, and `setCategoryArchived(id, archived, expectedRevision)` preserve references and category history. |
| Settings | `getSettings()` loads the currency and ledger revision. `setCurrency(currency, expectedRevision)` verifies the ledger is empty and saves the new currency within one database transaction. |
| Reports | `summarizeTransactions(transactions)` returns income, gross expenses, refunds, spending after refunds, and net cash flow. `breakdownByCategory(transactions, categories)` applies the same rules to each group. `buildYearReport(year)` loads the year once and returns totals plus all 12 months. |
| Storage | `openDatabase()` opens or upgrades the schema. Commit each mutation together with its revision update. Report success only after the IndexedDB transaction completes. |
| Backups | `exportBackup()` reads a consistent snapshot. `previewBackup(file)` validates and returns counts, currency, date range, and the current ledger revision. `restoreBackup(preview)` replaces the ledger atomically after confirmation and a revision check. `resetLedger(expectedRevision)` clears the ledger and returns to setup. |

## Privacy, storage, and recovery

- Keep transactions, descriptions, and backups out of the repository, deployment artifacts, URLs, and logs. Use fictional transactions for demos and tests. Bundle assets locally and keep analytics and third-party scripts out of the app.
- IndexedDB storage belongs to a browser profile and web origin. Other apps on the same hostname share an origin even if they use different URL paths. For personal records, choose a stable HTTPS origin you control and prefer a hostname dedicated to the tracker. Use a JSON backup to move to another browser, device, or hostname. [MDN on browser storage, persistence, and origins](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- Explain where records live during setup. Offer persistent browser storage where supported, with regular JSON downloads as the recovery method for site data being cleared, device loss, or browser storage eviction. Label downloads as unencrypted and suggest storing them in a protected location. [MDN on storage eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- For a restore, read the file locally and validate its format version, currency, unique IDs, dates, amounts, and category references. Preview counts and date range, offer a backup of the current ledger, and get confirmation before replacing data. Reject unsupported or invalid files before any write. Restore a valid snapshot in one database transaction so a failed restore preserves the existing ledger. Restoring the same snapshot again produces the same records without duplicates. [MDN on IndexedDB transactions](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Basic_Terminology)
- Compare the expected ledger revision with the stored one inside each write transaction to guard against changes from another tab. If the revision changed, refresh the data and keep any unsaved input available for review. Show storage failures with a clear retry path. Use versioned schema migrations and test them against existing data before release.

## Implementation and deployment checklist

1. **Scaffold the project.** Initialize Vite with React and TypeScript. Commit the package lockfile and add commands for development, linting, type checking, tests, and production builds. Establish the responsive layout and navigation. Use hash-based routes if distinct screens need URLs so a page refresh still loads the static entry point.
2. **Implement and test the ledger rules.** Add the data types, amount and date validation, period calculations, report aggregation, and fictional fixtures. Verify the worked example before building charts.
3. **Build persistence and entry forms.** Create IndexedDB stores and date indexing. Implement currency setup, transaction entry and editing, list filters, deletion, and category management. Verify that entries survive a browser reload and that failed saves leave the last saved state intact.
4. **Build the dashboard.** Add month and year selection, totals, category breakdowns, and the 12-month chart and table. Implement drill-downs, empty states, and clear formatting for negative values. Verify that switching periods and changing an entry update the figures.
5. **Ship backup and recovery.** Add versioned export, restore preview and confirmation, and reset. Test a round trip into a fresh browser profile before using the app for real records.
6. **Verify the production build.** Run lint, type checks, unit tests, and a browser smoke test. Check the built app under the intended repository path, and verify keyboard use, narrow screens, and storage error states. Use fictional data for every check.
7. **Publish through GitHub Actions.** Create or connect a GitHub repository. In **Settings → Pages → Build and deployment**, select **GitHub Actions**. Set Vite’s `base` to `/<repository-name>/` for a project site, or `/` for a root site or a custom domain serving this app at its root. On pull requests and updates to `main`, install dependencies with `npm ci`, run the checks, and build with `npm run build`. On successful builds from `main`, upload `dist` and deploy it with the official Pages actions. Give the deployment job only the permissions it needs. Enable HTTPS enforcement and open the deployed URL to verify asset loading, transaction persistence, and a backup round trip. [GitHub Pages workflow guide](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Vite base path guidance](https://vite.dev/guide/static-deploy.html#github-pages) · [GitHub Pages HTTPS guide](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https)
8. **Maintain releases.** Keep a short setup and backup guide with the project. Review dependency updates, test migrations before publishing, and tag working releases. For a faulty deployment, redeploy a verified build that can read the current schema, or fix the issue on the current schema and redeploy. Confirm that deployment updates preserve existing records at the same origin.

### Release acceptance checks

| Check | Expected result |
| --- | --- |
| Amounts and dates | Decimal inputs sum exactly. Invalid dates and excess fractional digits show field errors. Leap day, month-end, and the December–January boundary land in the correct periods. |
| Reports | The worked example matches. The 12 monthly totals sum to the yearly totals for each metric. Empty months show zeros. Refunds reduce spending in their own month and category. |
| Edits and categories | Editing an entry’s date moves it between periods. Changing its amount updates both views. Archiving a category preserves history. Deleting a confirmed entry removes it from reports. |
| Recovery | Export and restore reproduce records, categories, currency, and totals. A malformed file, a failed write, or a stale restore preview leaves the current ledger intact. |
| Browser and deployment | The app works at the published HTTPS URL and after refresh. A narrow-screen user can enter and browse transactions. A keyboard user can complete the same flows. Browser network inspection shows that entering, editing, exporting, and restoring records sends no transaction data over the network. |

## Later features

- Monthly category budgets and recurring plans are implemented. Prior-year comparisons remain a future enhancement.
- Add bank CSV import with column mapping, a preview, and duplicate review. Native Excel export is implemented; text cells are written as literal strings so descriptions cannot become executable formulas. Keep versioned JSON as the recovery format.
- Add account balances and explicit transfers together so movements reconcile without inflating income or spending. Add multi-currency reporting when exchange rates, conversions, and rounding rules have been defined.
- If automatic cross-device sync becomes essential, introduce a separate authenticated backend with per-user authorization, backup and deletion controls, and conflict handling. GitHub Pages can continue serving the frontend.
