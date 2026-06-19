# strftime.dev (and the strptime.dev sibling)

Interactive Python `strftime()` reference and live tester. A small static site,
prerendered at build time for SEO and hydrated in the browser into a live tool.

## Layout

| File | Role |
|------|------|
| `core.js` | Shared engine + directive metadata. Runs in **both** the browser and Node, so the tool and the docs always agree. No DOM, no Node APIs — only `Intl`. |
| `app.js` | Browser-only hydration: ticking clock, live formatting, clickable inserts, copy buttons. No-ops on content pages. |
| `styles.css` | Dark theme. |
| `build.js` | Node generator. Prerenders every page into `./dist` plus `sitemap.xml` and `robots.txt`. |
| `serve.js` | Local preview server (not used in production). |

## Develop locally

```
node build.js      # generates ./dist
node serve.js       # preview at http://localhost:8787
```

`file://` won't work because pages use absolute asset paths (`/styles.css`); use the server.

## Deploy to Cloudflare Pages

1. Push this folder to a Git repo (GitHub).
2. Cloudflare dashboard → Pages → Connect to Git → select the repo.
3. Build settings:
   - **Build command:** `node build.js`
   - **Build output directory:** `dist`
4. Add the custom domain `strftime.dev` (registered via Cloudflare Registrar at wholesale cost).
5. Analytics: enable **Cloudflare Web Analytics** for the domain, copy the beacon token,
   and uncomment the snippet in `build.js`'s `layout()` head. No cookie banner required.

Static output + Cloudflare's unlimited, unmetered bandwidth means traffic (including bots)
cannot generate a bill.

## The strptime sibling

`strptime.dev` reuses `core.js` directly (the directive table includes `strp` parsing
notes for every directive). Plan: copy this project, point `build.js`'s `SITE` config at
strptime, swap the home page from "format a date" to "parse a string + format → resulting
datetime fields," and cross-link the two sites (already wired in the nav/footer).

## SEO notes

- Each page is prerendered with a unique `<title>`, meta description, and canonical URL.
- Per-directive (`/directives/...`) and per-example (`/examples/...`) pages target long-tail
  queries; the home page targets "strftime" / "python strftime".
- `?fmt=` on the home page is for live sharing only and canonicalizes to `/` — arbitrary
  format combinations are intentionally **not** mass-indexed.
- Ranking #1 for "strftime" also needs backlinks (Stack Overflow answers, awesome-python
  lists, dev blogs). The interactive angle is the hook that earns them.
