# RC STORE

An editorial men's fashion storefront for RC STORE in Haroonabad, Pakistan. The site includes a responsive product catalogue, product detail pages with WhatsApp ordering, a social gallery, customer enquiries, and an authenticated Supabase admin dashboard.

## Run locally

```sh
npm install
npm run dev
```

Without Supabase credentials the storefront runs with a clearly labelled sample catalogue. Its remote stock photography is editorial placeholder photography, not photographs of RC STORE inventory or actual TikTok content. Replace sample data in `src/data.ts` and upload actual product photography from the dashboard when available.

## Configure Supabase

1. Create a Supabase project and copy `.env.example` to `.env`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using the project's public project URL and anon/publishable key.
3. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates the products, homepage banners, customer enquiries, public product-image bucket, and row-level security policies.
4. Create an administrator account in Supabase Authentication. Set its **app metadata** to include `{ "role": "admin" }` using the Supabase dashboard or a trusted server/admin API. Never put a Supabase service-role key in this frontend or in `.env` variables prefixed with `VITE_`.
5. Optionally set `VITE_WHATSAPP_NUMBER` to the store's WhatsApp number in international format using digits only, for example `923XXXXXXXXX`. If omitted, the order link opens WhatsApp with a prefilled message and lets the customer select a recipient.

The admin dashboard checks the authenticated user's app metadata, and the database policies independently enforce the `admin` role. Public visitors can read active products and banners and submit enquiries; they cannot manage store content. Product images are limited to 5 MB per upload in the browser.

## Build

```sh
npm run build
npm run preview
```
# rcstore_app

## Phase 1 — Owner-friendly dashboard

**One-time update for an existing Supabase project:** open the Supabase *SQL Editor*, paste the whole of `supabase/schema.sql` and press Run. It is safe to re-run; it adds the category list and the "New" / "Featured" switches without touching your products.

What the store owner can now do from `/admin` (bookmark it on the phone — there is no public link to it any more):

| Job | Where |
|---|---|
| Piece sold → lower stock | Products → tap **−** (or type a number) |
| Sold out / back in stock | Products → tap **−** down to 0, **+** to restock |
| Hide a piece without deleting | Products → **Hide** / **Show** |
| Add a similar piece fast | Products → **Copy**, change the name, photos and price |
| Add photos from the phone | Edit / Add → **Take or choose photos** (photos are shrunk automatically; first photo is the cover) |
| Run a discount | Edit → fill **Original price** (the % badge appears by itself) |
| Choose what shows in New arrivals | Edit → tick **Show in "New arrivals"** (if none are ticked, the newest pieces show) |
| Add / rename shelves | **Categories** tab (empty shelves stay hidden from customers) |
| Change the homepage banner | **Banners** tab → upload a photo, pick where it leads |
| Reply to a customer | **Enquiries** tab → **Reply on WhatsApp** |

## Phase 2 — Store settings

**One-time update:** run the whole of `supabase/schema.sql` again in the Supabase *SQL Editor* (safe to re-run). It creates the `store_settings` table with one row the owner edits.

Open `/admin` → **Store settings**. Everything below changes the live website the moment he presses Save:

| Setting | Where it shows |
|---|---|
| WhatsApp number for orders | Every "Order on WhatsApp" button (typed as `0300 1234567`, saved with the 92 code). Includes a **Test this number** link |
| Shop phone (optional) | Footer and "See you at the store" section, tap-to-call |
| Shop address, opening hours | Footer and "See you at the store" section |
| "Get directions" link (optional) | Directions buttons; if empty, Google Maps searches the address |
| TikTok username | All TikTok buttons and the footer (pasting the TikTok link also works) |
| Big headline + line under it | Homepage hero |
| Announcement bar (optional) | Thin bar across the top of every page; clear it to remove |

Until the owner changes something, the site shows the original text. `VITE_WHATSAPP_NUMBER` in `.env` still works as a fallback if no number has been saved.

## Phase 3 — Deploying from GitHub

1. Push this folder to a **private** GitHub repository (`.env` is git-ignored, so your keys are not uploaded).
2. **Cloudflare** (free, allows commercial sites): dashboard → *Create app* → import from GitHub → pick the repo. Build command `npm run build`. Deploy command `npx wrangler deploy` (the default). `wrangler.jsonc` in this repo already tells Cloudflare to serve `dist/` and to send unknown paths like `/admin` to the app.
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as **build** variables (the site reads them while it is built, so redeploy after changing them).
4. Every `git push` redeploys automatically. Store content (products, stock, banners, settings) lives in Supabase, so the owner never needs GitHub or Cloudflare — only code changes need a push.
5. The owner's dashboard is at `https://<your-site>/admin`.

`vercel.json` is included for Vercel hosting. Vercel's free Hobby plan is restricted to non-commercial use, so a paid shop site there needs Vercel Pro. `public/_headers` (Cloudflare/Netlify) and `vercel.json` both tell search engines not to index `/admin`.

## Phase 4 — Polish, motion and a more reliable dashboard

**Run `supabase/schema.sql` once more** (safe to re-run). It adds size limits to the public enquiry form.

- **Admin no longer loses your work.** Switching apps or tabs does not reload the dashboard, and every form is auto-saved as a draft on the device. If the phone unloads the browser (for example while the camera is open) the dashboard reopens the same form with everything typed so far. Drafts last 24 hours; Save or Cancel clears them.
- **Animations:** staggered hero entrance and slow photo drift, a scrolling ticker, sections and product cards that rise into view, a second product photo on hover, shimmering loading placeholders and a gold loading bar, soft page transitions, button/link micro-interactions. Everything switches off automatically for people who set "reduce motion" on their phone.
- **Faster:** the heavy database library now loads only for `/admin`; customers download about half as much code (≈74 KB gzipped).
- **Fixes:** header menu links no longer reload the page; opening a product link directly shows a loading placeholder instead of "piece not found"; the fake "01 / 04" hero counter is gone; the TikTok section now shows the shop's own pieces and the real TikTok username; the enquiry form has a hidden spam trap, validates the phone number and no longer stays on "Message sent".
- **Search/SEO:** every page has its own title and description, product pages include Google product data, the shop is described to Google as a local clothing store, `robots.txt` hides `/admin`, and there is a favicon.

- **WhatsApp orders include the product link.** The message the customer sends now ends with a link to the exact piece, so the owner can open it straight from the chat.
