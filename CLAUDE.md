# F1 Race Oracle

- Python pipeline in `f1/`, run with `python -m f1 update|ingest|publish|backtest`. Tests: `python -m pytest`.
- Frontend in `frontend/` (React 19 + Vite, static). `npm run build`, `npm run lint`.
- `frontend/public/api/` is generated. Never edit it by hand.
- Features may only use races earlier than the one predicted. Stored predictions are never rewritten after their cut-off.
- Keep the existing design: inline styles, `#070707` dark theme, Barlow Condensed / DM Sans / DM Mono.
