# Business Planning — Arabic Business Plan Generator

An Arabic-first, right-to-left business-planning web application. Users enter basic information about a small business and receive a structured plan covering strategy, marketing, SWOT analysis, and a practical 90-day action roadmap.

## Current implementation

- `public/index.html`: Arabic RTL multi-step business intake form and plan interface.
- `public/styles.css`: responsive visual styling.
- `public/app.js`: form navigation, validation, progress feedback, generated-plan presentation, and client-side interactions.
- `server.js`: Express server, static asset hosting, and the `/api/generate` endpoint.

The current checked-in interface brands the product as **Business Planning / منصة تخطيط الأعمال الصغيرة**. The repository name mentions suppliers, but the visible application is currently a business-plan generator rather than a full supplier-management or ERP system.

## Requirements and setup

Use Node.js 18+ (for the built-in Fetch API) and npm. Install the server dependencies used by the source (Express and CORS; dotenv is optional):

```bash
npm init -y
npm install express cors dotenv
node server.js
```

Open `http://localhost:3000` in a browser. Set `PORT`, `CORS_ORIGIN`, and any provider credentials required by the generation endpoint through the environment. Do not place credentials in JavaScript or commit a populated `.env` file.

## API

The Express application serves the static interface from `public/` and exposes a plan-generation endpoint at `POST /api/generate`. Inspect the request handling in `server.js` for the current request schema and upstream provider requirements before integrating another client.

## Security and production notes

- The current CORS default is permissive. Set an explicit trusted origin list before deployment.
- The in-memory IP rate limiter is process-local and does not coordinate multiple server instances.
- Configure request-size limits, upstream timeouts, provider-key handling, privacy/retention rules, and monitoring before accepting public traffic.
- Generated business advice is a planning aid, not legal, tax, accounting, or investment advice.

## Project status

This is a small Node.js/vanilla-JavaScript web application. It does not currently contain a database-backed supplier inventory, purchase-order workflow, or verified enterprise resource-planning module.

## License

No license file is currently present.
