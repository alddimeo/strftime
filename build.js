/*
 * build.js — prerenders the whole static site into ./dist.
 *
 * Run: node build.js   (Cloudflare Pages build command: `node build.js`, output dir: dist)
 *
 * Everything is generated from core.js so the documented examples and the live
 * tool can never drift apart. Output is plain static HTML — no runtime cost.
 */
const fs = require('fs');
const path = require('path');
const S = require('./core.js');

/* ---------------- site config (the sibling reuses this with different values) ---------------- */

const SITE = {
  tool: 'strftime',
  fn: 'strftime()',
  origin: 'https://strftime.dev',
  tagline: 'Interactive Python strftime() reference & live format tester',
  sibling: { name: 'strptime', origin: 'https://strptime.dev', verb: 'parse' }
};

const DIST = path.join(__dirname, 'dist');

// Deterministic reference instant for all prerendered examples:
// 2026-06-18 13:45:30, interpreted as a *naive* UTC wall clock so the values
// match Python's datetime(2026, 6, 18, 13, 45, 30).strftime(...) exactly.
const REF = new Date('2026-06-18T13:45:30Z');
const REF_CTX = S.buildContext(REF, { timeZone: 'UTC', locale: 'en-US', tzMode: 'naive' });
const PY_DT = 'datetime(2026, 6, 18, 13, 45, 30)';

/* ---------------- helpers ---------------- */

function esc(s) {
  return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
function attr(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function exampleOf(token) {
  return S.render(token, REF_CTX).output;
}
function directiveSlug(token) {
  if (token === '%%') return 'percent-literal';
  let t = token.slice(1);
  let nopad = false;
  if (t[0] === '-') { nopad = true; t = t.slice(1); }
  const caseWord = (t === t.toUpperCase() && t !== t.toLowerCase()) ? 'uppercase' : 'lowercase';
  return caseWord + '-' + t.toLowerCase() + (nopad ? '-no-pad' : '');
}
function write(rel, html) {
  const full = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
}

/* ---------------- shared layout ---------------- */

function layout(o) {
  // o: { title, desc, canonical, main, schema, bodyClass }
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
<!-- Analytics: paste your Cloudflare Web Analytics beacon here when the domain is live (no cookie banner needed).
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"YOUR_TOKEN"}'></script>
-->
</head>
<body${o.bodyClass ? ` class="${o.bodyClass}"` : ''}>
<header class="site-header"><div class="wrap-wide">
  <a class="brand" href="/">${SITE.tool}()</a>
  <nav class="nav">
    <a href="/examples/">Common</a>
    <a href="/docs/">Docs</a>
    <a class="sibling" href="${SITE.sibling.origin}">${SITE.sibling.name}.dev &rarr;</a>
  </nav>
</div></header>

<main><div class="${o.wide ? 'wrap-wide' : 'wrap'}">
${o.main}
</div></main>

<!-- Ad slot: left empty/off by default. Drop an ad unit here once the domain is live and approved. -->
<div class="wrap"><aside class="ad-slot" data-ad hidden></aside></div>

<footer class="site-footer"><div class="wrap">
  <div class="cols">
    <div><strong>${SITE.tool}.dev</strong><br />${esc(SITE.tagline)}</div>
    <div><a href="/">Tester</a><br /><a href="/docs/">Docs</a><br /><a href="/examples/">Common</a></div>
    <div><a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a> &mdash; ${SITE.sibling.verb} dates the other way</div>
  </div>
  <p class="disclaim">Runs entirely in your browser. Locale and time-zone names come from your system (Intl/CLDR) and are representative; exact output can vary by platform, the same way Python's <code>${SITE.fn}</code> depends on the underlying C library and locale.</p>
</div></footer>

<script src="/core.js"></script>
<script src="/app.js"></script>
</body>
</html>`;
}

/* ---------------- reusable fragments ---------------- */

function referenceTable(insertable) {
  let html = '';
  for (const group of S.GROUPS) {
    const rows = S.DIRECTIVES.filter(d => d.group === group)
      .sort((a, b) => (b.common - a.common));
    if (!rows.length) continue;
    html += `<div class="ref-group"><h3>${esc(group)}</h3><table class="ref-table"><tbody>`;
    for (const d of rows) {
      const ex = exampleOf(d.token);
      const plat = d.platform ? '<span class="plat">platform-specific</span>' : '';
      let trAttrs, tok, exCell;
      if (insertable) {
        trAttrs = `class="ref-row" data-row-token="${attr(d.token)}" data-insert="${attr(d.token)}"`;
        tok = `<span class="ref-tokname">${esc(d.token)}</span>`;
        exCell = `<td class="ref-ex" data-live-token="${attr(d.token)}">${esc(ex)}</td>`;
      } else {
        const href = `/directives/${directiveSlug(d.token)}/`;
        trAttrs = `class="ref-row" data-row-token="${attr(d.token)}" data-href="${href}"`;
        tok = `<a href="${href}">${esc(d.token)}</a>`;
        exCell = `<td class="ref-ex">${esc(ex) || '&nbsp;'}</td>`;
      }
      html += `<tr ${trAttrs}><td class="ref-tok">${tok}${plat}</td><td class="ref-desc">${esc(d.desc)}</td>${exCell}</tr>`;
    }
    html += '</tbody></table></div>';
  }
  return html;
}

function presetChips() {
  return '<div class="chips">' + S.PRESETS.map(p =>
    `<button type="button" class="chip" data-fmt="${attr(p.fmt)}">${esc(p.label)}<small>${esc(p.fmt)}</small></button>`
  ).join('') + '</div>';
}

function pySnippet(fmt, value) {
  return `from datetime import datetime
dt = ${PY_DT}
dt.strftime(${JSON.stringify(fmt)})
# => ${JSON.stringify(value)}`;
}

/* ---------------- pages ---------------- */

function buildHome() {
  const defaultFmt = '%m/%d/%Y %I:%M %p';
  const initial = S.render(defaultFmt, REF_CTX).output;
  const pyInitial = `datetime.now().strftime(${JSON.stringify(defaultFmt)})`;

  const zoneOptions = S.TIMEZONES.map(z => `<option value="${attr(z)}">${esc(z)}</option>`).join('');
  const localeOptions = S.LOCALES.map(l => `<option value="${attr(l.id)}">${esc(l.label)}</option>`).join('');

  const main = `
<h1 class="sr-only">Python ${SITE.fn} format tester and directive reference</h1>

<div class="app">
  <section class="app-tool tool" aria-label="strftime tester">
    <div class="io-label">Format string
      <button class="copy" type="button" data-copy="fmt" style="margin-left:auto">Copy format</button>
    </div>
    <div class="io-row">
      <div class="input-group">
        <input id="fmt-input" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" value="${attr(defaultFmt)}" aria-label="strftime format string" />
        <button type="button" id="fmt-clear" class="ig-btn" aria-label="Clear format string" title="Clear">&times;</button>
      </div>
    </div>

    <div class="io-label" style="margin-top:14px">Output
      <button class="copy" type="button" data-copy="output" style="margin-left:auto">Copy output</button>
    </div>
    <div id="fmt-output">${esc(initial)}</div>
    <div id="now-line">Reference time: ${esc(S.render('%Y-%m-%d %H:%M:%S', REF_CTX).output)} (UTC, naive)</div>

    <div class="io-label" style="margin-top:14px">Python
      <button class="copy" type="button" data-copy="py" style="margin-left:auto">Copy code</button>
    </div>
    <pre class="py-code"><code><span class="py-imp">from datetime import datetime</span>
<span id="py-snippet">${esc(pyInitial)}</span></code></pre>

    <div class="io-label" style="margin-top:16px">Common formats</div>
    ${presetChips()}

    <div class="controls" style="margin-top:16px">
      <div class="control"><label for="ctl-tzmode">Datetime</label>
        <select id="ctl-tzmode"><option value="aware">Aware (has time zone)</option><option value="naive">Naive (no time zone)</option></select>
      </div>
      <div class="control"><label for="ctl-zone">Time zone</label>
        <select id="ctl-zone">${zoneOptions}</select>
      </div>
      <div class="control"><label for="ctl-locale">Locale</label>
        <select id="ctl-locale">${localeOptions}</select>
      </div>
    </div>

  </section>

  <aside class="app-docs" aria-label="directive reference">
    <p class="app-docs-hint">Click or type any directive to insert it. </p>
    ${referenceTable(true)}
  </aside>
</div>

<section class="below">
<h2>Frequently asked questions</h2>
<dl class="faq">
  <dt>What is Python's strftime?</dt>
  <dd><code>datetime.strftime(format)</code> turns a date/time object into a string using directives like <code>%Y</code> (year) and <code>%H</code> (hour). The reverse, parsing a string into a datetime, is <code>strptime</code> &mdash; try <a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a>.</dd>
  <dt>Why are %z and %Z empty?</dt>
  <dd>A <em>naive</em> datetime has no time-zone info, so those directives produce an empty string. Switch the Datetime control to <strong>Aware</strong> to see an offset and zone name.</dd>
  <dt>What does %-d do?</dt>
  <dd>It prints the day with no leading zero (<code>6</code> instead of <code>06</code>). The <code>-</code> modifier is platform-specific (Linux/macOS) and is not available on Windows.</dd>
  <dt>How do I get the leading zero off the hour or month?</dt>
  <dd>Use <code>%-H</code>, <code>%-m</code>, etc. on Linux/macOS, or strip it in Python with <code>str(int(...))</code> for portability.</dd>
</dl>
</section>`;

  write('index.html', layout({
    title: `strftime() — Python Date Format Tester & Reference`,
    desc: 'Interactive Python strftime() tester: type a format string, see it rendered live against the current time, with a full reference for every directive (%Y, %m, %d, %H, %M, %S and more) and copy-paste Python code.',
    canonical: '/',
    wide: true,
    main,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'strftime.dev',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      description: 'Interactive Python strftime() format tester and directive reference.'
    }
  }));
}

function buildCheatsheet() {
  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; Docs</div>
<h1>Python <code>strftime()</code> cheat sheet &amp; directive reference</h1>
<p class="lede">Every Python <code>strftime</code> directive with a description and a live example, grouped by what it formats. Examples use <code>${esc(PY_DT)}</code>.</p>
<p><a class="btn" href="/">Open the live tester &rarr;</a></p>
<div id="directives">${referenceTable(false)}</div>
<div class="note">Names for months, weekdays and AM/PM depend on the active locale; <code>%z</code> and <code>%Z</code> are empty for naive datetimes. The same directives are used by <a href="${SITE.sibling.origin}">${SITE.sibling.name}</a> to parse strings back into dates.</div>`;
  write('docs/index.html', layout({
    title: 'Python strftime() cheat sheet — all directives with examples',
    desc: 'A complete Python strftime cheat sheet and directive reference: every directive (%Y %m %d %H %M %S %j %A %a %p %z and more) with descriptions and live examples, grouped by category.',
    canonical: '/docs/',
    main
  }));
}

function buildExamplesIndex() {
  const cards = S.PRESETS.map(p =>
    `<a class="card" href="/examples/${p.slug}/"><span class="t">${esc(p.label)}</span><span class="d">${esc(p.fmt)}</span></a>`
  ).join('');
  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; Common</div>
<h1>Common Python <code>strftime()</code> formats</h1>
<p class="lede">The most common real-world date and time formats, with the exact <code>strftime</code> string for each.</p>
<div class="cards">${cards}</div>`;
  write('examples/index.html', layout({
    title: 'Common Python strftime formats — ISO 8601, US date, timestamps & more',
    desc: 'Ready-to-use Python strftime examples: ISO 8601, US date, 12-hour time, log timestamps, RFC 2822, filename-safe timestamps and more, with copy-paste format strings.',
    canonical: '/examples/',
    main
  }));
}

function buildExamplePage(p) {
  const value = S.render(p.fmt, REF_CTX).output;
  const segs = S.render(p.fmt, REF_CTX).segments.filter(s => s.type === 'directive' && s.meta);
  const breakdown = segs.map(s =>
    `<tr><td class="ref-tok"><a href="/directives/${directiveSlug(s.token)}/">${esc(s.token)}</a></td><td class="ref-desc">${esc(s.meta.desc)}</td><td class="ref-ex">${esc(s.value) || '&nbsp;'}</td></tr>`
  ).join('');
  const related = S.PRESETS.filter(x => x.slug !== p.slug).slice(0, 4)
    .map(x => `<a class="card" href="/examples/${x.slug}/"><span class="t">${esc(x.label)}</span><span class="d">${esc(x.fmt)}</span></a>`).join('');

  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; <a href="/examples/">Common</a> &rsaquo; ${esc(p.label)}</div>
<h1>${esc(p.label)} in Python <code>strftime()</code></h1>
<p class="lede">${esc(p.blurb)}</p>
<div class="tool">
  <div class="io-label">Format string</div>
  <div id="fmt-output" style="color:var(--text)">${esc(p.fmt)}</div>
  <div class="io-label" style="margin-top:14px">Example output</div>
  <div id="fmt-output">${esc(value)}</div>
</div>
<p><a class="btn" href="/?fmt=${encodeURIComponent(p.fmt)}">Edit this format in the live tester &rarr;</a></p>

<h2>In Python</h2>
<pre><code>${esc(pySnippet(p.fmt, value))}</code></pre>

<h2>Directives used</h2>
<table class="ref-table"><tbody>${breakdown}</tbody></table>

<h2>Related formats</h2>
<div class="cards">${related}</div>`;
  write(`examples/${p.slug}/index.html`, layout({
    title: `${p.label} in Python strftime — ${p.fmt}`,
    desc: `How to format a ${p.label.toLowerCase()} in Python with strftime using ${p.fmt}. Example output, the datetime code, and a breakdown of each directive.`,
    canonical: `/examples/${p.slug}/`,
    main
  }));
}

function buildDirectivePage(d) {
  const slug = directiveSlug(d.token);
  const value = exampleOf(d.token);
  const related = S.DIRECTIVES.filter(x => x.group === d.group && x.token !== d.token)
    .map(x => `<a class="card" href="/directives/${directiveSlug(x.token)}/"><span class="t">${esc(x.token)}</span><span class="d">${esc(x.desc).slice(0, 60)}</span></a>`).join('');
  const platNote = d.platform
    ? '<div class="note">This directive uses the <code>-</code> modifier, which is platform-specific (Linux/macOS, glibc). It is not supported on Windows.</div>'
    : '';
  const localeNote = /locale/i.test(d.desc)
    ? '<div class="note">Output depends on the active locale. This page shows the C/English value; switch locales in the <a href="/">tester</a> to see others.</div>'
    : '';

  const main = `
<div class="crumbs"><a href="/">Home</a> &rsaquo; <a href="/docs/">Docs</a> &rsaquo; ${esc(d.token)}</div>
<h1>Python <code>strftime</code> directive <code>${esc(d.token)}</code></h1>
<p class="lede">${esc(d.desc)}</p>
<div class="tool">
  <div class="io-label">Example (from ${esc(PY_DT)})</div>
  <div id="fmt-output">${esc(value) || '(empty for a naive datetime)'}</div>
</div>
${platNote}${localeNote}
<h2>In Python</h2>
<pre><code>${esc(pySnippet(d.token, value))}</code></pre>

<h2>Parsing with strptime</h2>
<p>${esc(d.strp)} See <a href="${SITE.sibling.origin}">${SITE.sibling.name}.dev</a> for the parsing side.</p>

<p><a class="btn" href="/?fmt=${encodeURIComponent(d.token)}">Try <code>${esc(d.token)}</code> in the live tester &rarr;</a></p>

<h2>Other ${esc(d.group)} directives</h2>
<div class="cards">${related}</div>`;
  write(`directives/${slug}/index.html`, layout({
    title: `Python strftime ${d.token} — ${d.desc.replace(/\.$/, '')}`,
    desc: `What ${d.token} means in Python strftime: ${d.desc} Example output and copy-paste datetime code.`,
    canonical: `/directives/${slug}/`,
    main
  }));
}

function buildSitemapAndRobots() {
  const urls = ['/', '/docs/', '/examples/']
    .concat(S.PRESETS.map(p => `/examples/${p.slug}/`))
    .concat(S.DIRECTIVES.map(d => `/directives/${directiveSlug(d.token)}/`));
  const today = new Date().toISOString().slice(0, 10);
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map(u => `  <url><loc>${SITE.origin}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
    '\n</urlset>\n';
  write('sitemap.xml', xml);
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE.origin}/sitemap.xml\n`);
}

/* ---------------- run ---------------- */

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Copy the shared runtime assets verbatim.
for (const f of ['core.js', 'app.js', 'styles.css', 'favicon.svg']) {
  fs.copyFileSync(path.join(__dirname, f), path.join(DIST, f));
}

buildHome();
buildCheatsheet();
buildExamplesIndex();
S.PRESETS.forEach(buildExamplePage);
S.DIRECTIVES.forEach(buildDirectivePage);
buildSitemapAndRobots();

const count = 3 + S.PRESETS.length + S.DIRECTIVES.length;
console.log(`Built ${count} pages + sitemap.xml + robots.txt into ./dist`);
