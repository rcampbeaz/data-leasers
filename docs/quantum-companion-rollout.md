# Quantum Companion rollout

The companion is embedded on every page as a version-pinned, integrity-checked script tag. This is
the procedure for moving it to a new release, and the reasons each step exists.

## What is live now

| | |
| --- | --- |
| Pinned version | see `npm run check:companion` |
| Host | `https://q.quantumbusinesspartners.com/widget/v<version>/q-widget.js` |
| Pages | 33, all pinned to one version with one digest |
| Wardrobe outfit | `data` — DataLeasers' own approved six-pose wardrobe |
| Fallback | none — the pages are static and render without the companion if the script fails |

The pin and the digest move together. An `integrity` attribute that does not match the served bytes
blocks the script exactly as a 404 would, and the page looks completely normal while it happens, so
neither value is ever typed by hand.

## Gates before a version may be pinned here

1. **The version is published.** `https://q.quantumbusinesspartners.com/widget/v<version>/q-widget.js`
   returns 200. An unpublished version fails this before anything is touched.
2. **The version is recorded live** in the SDK's `infra/cloudflare/releases.json`, and that ledger
   still lists every earlier published version — a release that quietly dropped an older path would
   break rollback.
3. **The host sends `access-control-allow-origin`.** The tag is cross-origin and SRI-pinned, so the
   fetch is a CORS request. Without the header the browser blocks it and the page silently loses its
   companion. `npm run check:companion` fails if the pinned bytes are not reachable and CORS-enabled.
4. **The release passed its own acceptance** on the site that runs it first — for a wardrobe change,
   that means the six poses and the seasonal accessories, not just the bundle loading.

## The outfit

Each business dresses Q in its own approved wardrobe, selected with `data-q-outfit` on the script tag.
The six poses live inside the widget bundle's asset tree (`outfits/<id>/`), so the attribute only
resolves on a version that ships that outfit — setting it against an older bundle is harmless and does
nothing at all, which is easy to mistake for working.

`npm run check:companion` prints the outfit the pages request. Before rolling forward, confirm the
target version actually contains `outfits/data/`; if it does not, the pages will keep rendering the
default Q with no error anywhere.

## Moving the pin

```bash
# 1. what is pinned now, and is it valid
npm run check:companion

# 2. rehearse without writing anything (add --file to use a candidate build before publication)
node scripts/pin-companion.mjs --version 1.0.0-rc.11

# 3. apply across every page, with this business's wardrobe
node scripts/pin-companion.mjs --version 1.0.0-rc.11 --outfit data --write

# 4. prove the result against the live host
npm run check:companion

# 5. build and deploy _site by the site's normal procedure, then check the deployed pages:
#    the companion mounts, the launcher is reachable by keyboard, and no console error mentions
#    integrity or CORS
```

## Rollback

The pin is the rollback: every published version stays served, so rolling back is step 3 with the
previous version number followed by a redeploy of `_site`. Do not rebuild the site to roll back a
companion version — that risks carrying unrelated changes with it.

## What is deliberately not automatic

Pinning a version here does not activate a business in the SDK's installation registry, and it does
not publish a release. Those are separate approvals: the registry entry records what a site runs and
is updated only after the deployed pages are verified.
