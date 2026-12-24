# Income Tracker

Personal income and expense tracker, built as an installable web app (PWA) for iPhone and desktop. All data stays on the device.

## Features

- Shifts at several restaurants, each with its own hourly rate
- Card tips and cash tips recorded separately on each shift
- Shift timer: pick a restaurant, tap **Start shift**, tap **End shift** when you leave. The running shift survives closing the app. Tips can be added right away or later: Home shows which shifts are missing them
- Actual pay from the payslip per restaurant and month, shown next to the estimate (hours × rate) with the difference; the actual amount replaces the estimate in the totals
- Avans: part of a month's pay that a restaurant paid early. It comes off the pay still to come and counts as income on the day it came, or, when you already have it in your balance, only comes off the pay
- Plain income entries and expenses
- A currency on every entry: EUR (default), USD, GBP or UAH, converted with the European Central Bank's daily rates from [frankfurter.dev](https://frankfurter.dev), and the Ukrainian hryvnia (UAH) from the [National Bank of Ukraine](https://bank.gov.ua/en/open-data/api-dev)
- Monthly totals (hourly pay, card tips, cash tips, other income, expenses by category, per restaurant) and a current balance
- Calendar: each day shows shifts, expected pay days, money in and out, to-dos and notes; tap a day to see it and add a shift, income, expense, to-do or note on that day
- To-do list with optional due dates (overdue and today highlighted) and simple notes; to-dos and notes with a date show on the calendar
- Backup export and restore (JSON, includes to-dos and notes) and CSV export for spreadsheets
- Looks like a banking app: balance and quick actions on Home, activity by day, restaurants as cards, amounts typed on a number pad. Dark mode follows the phone
- Optional Face ID lock (Settings) with a backup PIN, checked on the device with no server. It is a screen lock, not encryption: the stored data and exported backups are not encrypted. If Face ID and the PIN are both lost, the lock can be removed after a 24-hour wait and the data stays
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
