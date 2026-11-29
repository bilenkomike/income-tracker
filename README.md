# Income Tracker

Personal income and expense tracker, built as an installable web app (PWA) for iPhone and desktop. All data stays on the device.

## Features (planned)

- Shifts at several restaurants, each with its own hourly rate
- Card tips and cash tips recorded separately on each shift
- Plain income entries and expenses
- A currency on every entry (EUR by default), converted with the European Central Bank's daily rates from [frankfurter.dev](https://frankfurter.dev)
- Monthly totals and a current balance

## Development

```bash
npm install
npm run dev    # start the app
npm test       # run unit tests
npm run build  # production build
```

## Code layout

- `src/domain/` contains the pure logic: data types, money in minor units, currency conversion, the rates provider with offline cache, monthly summary, and current balance.
