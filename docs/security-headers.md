# Security headers

**Status: live at the origin (29 December 2026).**

The headers for `dataleasers.com` are set in `/home/dataleasers/public_html/.htaccess`
on the Virtualmin server, not in a Cloudflare Transform Rule or at the edge. The
Virtualmin vhost allows `.htaccess` overrides and `mod_headers` is available. The
deploy workflow's rsync excludes `.htaccess` from `--delete`, so the file is kept
across normal site deploys. If the origin is ever rebuilt, recreate it with the
block below.

| Header | Value |
| --- | --- |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=()` |
| `X-Frame-Options` | `SAMEORIGIN` |
| `Content-Security-Policy` | see below |

Add `preload` to HSTS only once every subdomain of the domain is confirmed
HTTPS-only; removing it afterwards takes months.

## Content Security Policy

```
default-src 'self';
script-src 'self' 'unsafe-inline' https://q.quantumbusinesspartners.com https://www.googletagmanager.com https://plausible.io https://static.cloudflareinsights.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: https://www.googletagmanager.com https://*.google-analytics.com;
font-src 'self' data:;
connect-src 'self' https://app.dataleasers.com https://q.quantumbusinesspartners.com https://*.google-analytics.com https://*.analytics.google.com https://plausible.io https://cloudflareinsights.com;
frame-ancestors 'self';
base-uri 'self';
form-action 'self' https://app.dataleasers.com
```

- `'unsafe-inline'` is required because the fit quiz (`index.html`) and the
  contact form (`contact.html`) both use inline `<script>`.
- `form-action` must include `https://app.dataleasers.com` because the contact
  form posts to `https://app.dataleasers.com/api/leads`.
- `q.quantumbusinesspartners.com`, the analytics hosts and Cloudflare Insights are
  allowed so the companion widget and the optional providers in
  `src/_data/analytics.js` keep working when they are switched on.

## Verify

```bash
curl -sI https://dataleasers.com/ \
  | grep -iE 'strict-transport|content-security|referrer-policy|x-content-type|permissions-policy|x-frame-options'
curl -sI https://dataleasers.com/assets/site.css | grep -i x-content-type
```

Every header should be listed. If Apache returns 500 after an edit, remove the
offending line in `.htaccess` immediately.
