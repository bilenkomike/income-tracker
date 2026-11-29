# Income Tracker

Personal income and expense tracker, built as an installable web app (PWA) for iPhone and desktop. All data stays on the device.

## Features

- Shifts at several restaurants, each with its own hourly rate
- Card tips and cash tips recorded separately on each shift
- Plain income entries and expenses
- A currency on every entry (EUR by default), converted with the European Central Bank's daily rates from [frankfurter.dev](https://frankfurter.dev)
- Monthly totals (hourly pay, card tips, cash tips, other income, expenses by category, per restaurant) and a current balance
- Backup export and restore (JSON) and CSV export for spreadsheets
- Works offline and installs to the iPhone home screen

## Development

```bash
npm install
npm run dev    # start the app
npm test       # run unit tests
npm run build  # production build
```

## Install on iPhone

Open the deployed site in Safari, tap Share, then **Add to Home Screen**. Export a backup from Settings now and then: removing the app from the home screen deletes its data.

## Deploy (Cloudflare Pages)

Connect this repo in Cloudflare Pages with build command `npm run build` and output directory `dist`.

## Code layout

- `src/domain/` contains the pure logic: data types, money in minor units, currency conversion, the rates provider with offline cache, monthly summary, and current balance.
- `src/data/` handles IndexedDB storage (Dexie), the rates cache, and backup and CSV export.
- `src/ui/` contains the screens and forms.
