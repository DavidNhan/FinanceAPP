# Ledger

Ledger is a personal finance tracker with monthly and yearly reports. It keeps income, spending, refunds, and categories in your browser using IndexedDB. The first release supports one currency per ledger.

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

Use **Settings → Download backup** to save a complete JSON copy. The file contains your transaction details in plain text. Store it in a protected location. To move to another browser or recover the ledger, choose the file in **Settings**, review the preview, and select **Restore ledger**. Restoring replaces the ledger in the current browser.

[Project plan](FINANCE_APP_PLAN.md)
