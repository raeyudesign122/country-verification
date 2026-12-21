# Country Verification (Privacy-First)

A minimal, privacy-focused country verification web application built with **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS**, designed for **Vercel**.

It checks whether a visitor's current network connection originates from **Iraq** using the [IPGeolocation.io](https://ipgeolocation.io/) API server-side and returns only a minimal country-level result:

- `Iraq` (`{"country":"IQ","status":"verified"}`)
- `Outside Iraq` (`{"country":"OTHER","status":"verified"}`)
- `Unable to Verify` (`{"country":null,"status":"unavailable"}`)

No IP address, city, region, coordinates, ISP, or upstream API payload is ever returned to the browser.

---

## Privacy & Security Architecture

- **Server-side API calls only:** `IPGEOLOCATION_API_KEY` is read strictly on the server in `src/lib/geolocation.ts` and is never bundled into client JavaScript or exposed in browser URLs.
- **Trusted platform IP extraction:** Visitor IPs are read exclusively from trusted Vercel platform headers (`x-vercel-forwarded-for`, and `x-real-ip` when `VERCEL=1`). Client-controlled `x-forwarded-for` headers, query parameters, and request bodies are ignored.
- **Data minimization:** The upstream request specifies `fields=country_code2` so only the 2-letter ISO country code is requested and validated.
- **No persistent storage:** No database, cookies, `localStorage`, `sessionStorage`, analytics, tracking scripts, external font CDNs, or application-level IP/request logging.
- **No caching:** All verification responses include `Cache-Control: no-store, private` and `Pragma: no-cache`, and the route is forced dynamic (`dynamic = "force-dynamic"`).
- **Ephemeral in-memory rate limiting:** Protects the endpoint from abuse (10 requests per 60 seconds per visitor) using a per-instance random HMAC-SHA256 salt held only in RAM, so raw IP addresses are not stored even in memory.
- **Important disclaimer:** While this application does not intentionally store or log visitor IP addresses or verification history, **Vercel and upstream infrastructure providers (such as IPGeolocation.io) may maintain operational logs independently**. Additionally, IP geolocation only estimates the country associated with a network connection and does not verify nationality or citizenship.

---

## Local Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variable

Copy `.env.example` to `.env.local` and add your IPGeolocation.io API key:

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
IPGEOLOCATION_API_KEY=your_actual_api_key_here
```

> **Note:** Never commit `.env` or `.env.local` to GitHub. They are excluded by `.gitignore`.

### 3. Run development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Localhost note:** Because the API strictly rejects loopback/private IPs and untrusted `x-forwarded-for` headers, clicking **Verify My Country** on `localhost` without Vercel edge headers will intentionally display **Unable to Verify**. To simulate a Vercel edge request locally, you can send a `POST` request with `x-vercel-forwarded-for` using `curl`:
>
> ```bash
> curl -X POST http://localhost:3000/api/verify-country -H "x-vercel-forwarded-for: 37.236.1.10"
> ```

### 4. Run tests & typecheck

```bash
npm test
npm run lint
npm run build
```

---

## Deploying to Vercel

1. Push this repository to GitHub (confirm `.env.local` is not tracked).
2. Import the repository in the [Vercel Dashboard](https://vercel.com/new).
3. Open **Project Settings → Environment Variables**.
4. Add:
   - **Name:** `IPGEOLOCATION_API_KEY`
   - **Value:** Your IPGeolocation.io API key
   - **Environments:** Production (and Preview if desired)
5. Deploy. Vercel will automatically provide trusted `x-vercel-forwarded-for` headers to the `/api/verify-country` Serverless Function.
