# gamy-associates

Website for Gamy Associates, architects in Madurai. Static HTML, CSS and JavaScript, with a Three.js scene of the D5-Agrini Residence and a PHP contact form.

- Open `index.html` in a browser to view it. The contact form needs a PHP host.
- Source is in `src/`; `js/main.js` is the built file. After editing `src/`, run `npm install` once, then `npm run build`.
- To host it, upload `index.html`, `404.html`, `.htaccess`, `robots.txt`, `sitemap.xml`, `send.php`, `css/`, `js/` and `assets/` to `public_html`.

## Vercel

Import the repository at vercel.com/new and deploy with the default settings. `vercel.json` holds the redirects and caching, and `api/send.mjs` replaces `send.php`.

The form sends email through [Resend](https://resend.com). Create the Resend account with gamydesigns@gmail.com, make an API key, add it in Vercel as `RESEND_API_KEY`, then redeploy. Without it, the form opens the visitor's email app instead.
