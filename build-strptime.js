/*
 * build-strptime.js — prerenders the strptime.dev sister site into ./dist-strptime.
 *
 * Reuses core.js (the shared engine, incl. the parser) and styles.css verbatim.
 * Run: node build-strptime.js   (Cloudflare Pages: build `node build-strptime.js`, output dir: dist-strptime)
 */
const fs = require('fs');
const path = require('path');
const S = require('./core.js');

const SITE = {
  tool: 'strptime',
  fn: 'strptime()',
  origin: 'https://strptime.dev',
  tagline: 'Interactive Python strptime() parser & format reference',
  sibling: { name: 'strftime', origin: 'https://strftime.dev', verb: 'format' }
};

const DIST = path.join(__dirname, 'dist-strptime');

const PAIRS = [
  { label: 'USA date & time', s: '06/18/2026 01:45 PM', f: '%m/%d/%Y %I:%M %p' },
  { label: 'USA date', s: '06/18/2026', f: '%m/%d/%Y' },
  { label: 'ISO 8601', s: '2026-06-18T13:45:30', f: '%Y-%m-%dT%H:%M:%S' },
  { label: 'ISO date', s: '2026-06-18', f: '%Y-%m-%d' },
  { label: 'Full date', s: 'Thursday, June 18, 2026', f: '%A, %B %d, %Y' },
  { label: 'Log timestamp', s: '2026-06-18 13:45:30', f: '%Y-%m-%d %H:%M:%S' },
  { label: 'Day Mon Year', s: '18 Jun 2026', f: '%d %b %Y' },
  { label: 'Time only', s: '13:45:30', f: '%H:%M:%S' }
];

function esc(s) { return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function attr(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function repr(f) {
  const a = [f.year, f.month, f.day, f.hour, f.minute, f.second, f.micro];
  while (a.length > 3 && a[a.length - 1] === 0) a.pop();
  return 'datetime.datetime(' + a.join(', ') + ')';
}

function write(rel, html) {
  const full = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
}

function layout(o) {
  const url = SITE.origin + o.canonical;
  const schema = o.schema ? '<script type="application/ld+json">' + JSON.stringify(o.schema) + '</script>' : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(o.title)}</title>
<meta name="description" content="${attr(o.desc)}" />
<link rel="canonical" href="${attr(url)}" />
<meta name="robots" content="index, follow" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${attr(o.title)}" />
<meta property="og:description" content="${attr(o.desc)}" />
<meta property="og:url" content="${attr(url)}" />
<meta name="twitter:card" content="summary" />
<meta name="theme-color" content="#0f1115" />
<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
<link rel="stylesheet" href="/styles.css" />
${schema}
<!-- Analytics: enable Cloudflare Web Analytics (automatic) for this Pages project. -->
</head>
<body>
<header class="site-header"><div class="wrap-wide">
  <a class="brand" href="/">${SITE.tool}()</a>
  <nav class="nav">
    <a href="/docs/">Docs</a>
    <a class="sibling" href="${SITE.sibling.origin}">${SITE.sibling.name}.dev &rarr;</a>
  </nav>
</div></header>

<main><div class="${o.wide ? 'wrap-wide' : 'wrap'}">
${o.main}
</div></main>

<div class="wrap"><aside class="ad-slot" data-ad hidden></aside></div>

<footer class="site-footer"><div class="wrap">
  <div class="cols">
    <div><strong>${SITE.tool}.dev</strong><br />${esc(SITE.tagline)}</div>
    <div><a href="/">Parser</a><br /><a href="/docs/">Docs</a></div>
    <div><a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a> &mdash; ${SITE.sibling.verb} dates the other way</div>
  </div>
  <p class="disclaim">Runs entirely in your browser. Month/weekday names come from your system (Intl/CLDR); a few locale directives (%c, %x, %X) and week-number directives are not supported for parsing here, matching how brittle they are in Python.</p>
</div></footer>

<script src="/core.js"></script>
<script src="/app.js"></script>
</body>
</html>`;
}

// Directives core.js's parser does not support (parseSpec returns null for these).
const SKIP_PARSE = new Set(['%G', '%U', '%W', '%V', '%c', '%x', '%X']);

function referenceTable(insertable) {
  let html = '';
  for (const group of S.GROUPS) {
    const rows = S.DIRECTIVES.filter(d => d.group === group && !/^Not used/.test(d.strp) && !SKIP_PARSE.has(d.token))
      .sort((a, b) => (b.common - a.common));
    if (!rows.length) continue;
    html += `<div class="ref-group"><h3>${esc(group)}</h3><table class="ref-table"><tbody>`;
    for (const d of rows) {
      const tok = insertable
        ? `<span class="ref-tokname">${esc(d.token)}</span>`
        : `${esc(d.token)}`;
      const trAttrs = insertable ? `class="ref-row" data-insert="${attr(d.token)}"` : '';
      html += `<tr ${trAttrs}><td class="ref-tok">${tok}</td><td class="ref-desc">${esc(d.strp)}</td></tr>`;
    }
    html += '</tbody></table></div>';
  }
  return html;
}

function presetChips() {
  return '<div class="chips">' + PAIRS.map(p =>
    `<button type="button" class="chip" data-pair="${attr(p.s + '|||' + p.f)}">${esc(p.label)}<small>${esc(p.f)}</small></button>`
  ).join('') + '</div>';
}

function buildHome() {
  const def = PAIRS[0];
  const r = S.parse(def.s, def.f, { locale: 'en-US' });
  const initial = r.ok ? repr(r.fields) : r.error;
  const pyInitial = `datetime.strptime(${JSON.stringify(def.s)}, ${JSON.stringify(def.f)})`;
  const localeOptions = S.LOCALES.map(l => `<option value="${attr(l.id)}">${esc(l.label)}</option>`).join('');

  const main = `
<h1 class="sr-only">Python ${SITE.fn} date parser and format reference</h1>

<div class="app">
  <section class="app-tool tool" aria-label="strptime parser">
    <div class="io-label">Date string
      <button class="copy" type="button" data-copy="string" style="margin-left:auto">Copy</button>
    </div>
    <div class="io-row"><div class="input-group">
      <input id="in-string" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" value="${attr(def.s)}" aria-label="date string to parse" />
      <button type="button" id="clr-string" class="ig-btn" aria-label="Clear date string" title="Clear">&times;</button>
    </div></div>

    <div class="io-label" style="margin-top:14px">Format</div>
    <div class="io-row"><div class="input-group">
      <input id="in-format" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" value="${attr(def.f)}" aria-label="strptime format string" />
      <button type="button" id="clr-format" class="ig-btn" aria-label="Clear format" title="Clear">&times;</button>
    </div></div>

    <div class="io-label" style="margin-top:14px">Result
      <button class="copy" type="button" data-copy="result" style="margin-left:auto">Copy</button>
    </div>
    <div id="parse-output">${esc(initial)}</div>
    <div id="fields"></div>

    <div class="io-label" style="margin-top:14px">Python
      <button class="copy" type="button" data-copy="py" style="margin-left:auto">Copy code</button>
    </div>
    <pre class="py-code"><code><span class="py-imp">from datetime import datetime</span>
<span id="py-snippet">${esc(pyInitial)}</span></code></pre>

    <div class="io-label" style="margin-top:16px">Common formats</div>
    ${presetChips()}

    <div class="controls" style="margin-top:16px">
      <div class="control"><label for="ctl-locale">Locale (for month / weekday names)</label>
        <select id="ctl-locale">${localeOptions}</select>
      </div>
    </div>
  </section>

  <aside class="app-docs" aria-label="directive reference">
    <p class="app-docs-hint">Click any directive to insert it into the format.</p>
    ${referenceTable(true)}
  </aside>
</div>

<section class="below">
<h2>Frequently asked questions</h2>
<dl class="faq">
  <dt>What is Python's strptime?</dt>
  <dd><code>datetime.strptime(string, format)</code> parses a string into a <code>datetime</code> using the same directives as <code>strftime</code>. To go the other way (datetime &rarr; string), use <a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a>.</dd>
  <dt>Why does my string fail to parse?</dt>
  <dd>strptime requires the whole string to match the format exactly — every literal character (dashes, slashes, spaces) must line up. Adjust the format until the Result shows a datetime.</dd>
  <dt>What if a field is missing?</dt>
  <dd>Unspecified fields default to 1900-01-01 00:00:00, exactly like Python. Parse <code>%H:%M</code> and you'll get a date of 1900-01-01.</dd>
</dl>
</section>`;

  write('index.html', layout({
    title: 'strptime() — Python Date String Parser & Format Reference',
    desc: 'Interactive Python strptime() parser: paste a date string and a format, see the resulting datetime live, with copy-paste code and a reference for every directive.',
    canonical: '/',
    wide: true,
    main,
    schema: {
      '@context': 'https://schema.org', '@type': 'WebApplication', name: 'strptime.dev',
      applicationCategory: 'DeveloperApplication', operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      description: 'Interactive Python strptime() date parser and directive reference.'
    }
  }));
}

function buildDocs() {
  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; Docs</div>
<h1>Python <code>strptime()</code> format directives</h1>
<p class="lede">Every directive <code>strptime</code> understands when parsing a string into a datetime, grouped by what it reads.</p>
<p><a class="btn" href="/">Open the live parser &rarr;</a></p>
${referenceTable(false)}
<div class="note">strptime uses the same directive table as <a href="${SITE.sibling.origin}">${SITE.sibling.name}</a>. Locale directives (%c, %x, %X) and week-number directives (%U, %W, %V, %G) are omitted here because they are unreliable for parsing.</div>`;
  write('docs/index.html', layout({
    title: 'Python strptime() directives — date parsing format reference',
    desc: 'A complete reference of Python strptime directives (%Y %m %d %H %M %S %B %b %p %z and more) for parsing date strings into datetime objects.',
    canonical: '/docs/',
    main
  }));
}

function buildSitemapAndRobots() {
  const urls = ['/', '/docs/'];
  const today = new Date().toISOString().slice(0, 10);
  write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url><loc>${SITE.origin}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n');
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE.origin}/sitemap.xml\n`);
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.copyFileSync(path.join(__dirname, 'core.js'), path.join(DIST, 'core.js'));
fs.copyFileSync(path.join(__dirname, 'styles.css'), path.join(DIST, 'styles.css'));
fs.copyFileSync(path.join(__dirname, 'favicon.svg'), path.join(DIST, 'favicon.svg'));
fs.copyFileSync(path.join(__dirname, 'app-strptime.js'), path.join(DIST, 'app.js'));

buildHome();
buildDocs();
buildSitemapAndRobots();
console.log('Built strptime.dev (home + docs + sitemap) into ./dist-strptime');
