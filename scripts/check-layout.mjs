#!/usr/bin/env node
/**
 * Horizontal-overflow gate for the built site.
 *
 * Why this exists: on /practice/ the phone layout scrolled sideways by 89px.
 * The cause was not a stray fixed width. The mobile collapse rule said
 *
 *     .practice-grid { grid-template-columns: 1fr }
 *
 * and a bare `1fr` is `minmax(auto, 1fr)` — the `auto` minimum resolves to the
 * item's *min-content* width. The chapter-drill <select> carries a 50-character
 * <option>; `min-width: 0` shrinks the select's used size but does nothing to
 * its intrinsic min-content width. The track therefore measured 461px inside a
 * 354px column and dragged the whole document to 479px on a 390px phone.
 *
 * That class of bug is invisible to a CSS linter and easy to miss in a
 * screenshot you only glance at. So this gate measures the real thing: load
 * every built route in a real Chrome at phone / tablet / desktop widths and fail
 * if the document scrolls sideways.
 *
 * Two rules this gate holds itself to, both learned the hard way:
 *
 *   1. A gate that cannot measure must FAIL, not pass. No Chrome, no harness,
 *      fewer measurements than expected — all failures. A check that reports
 *      clean because it ran nothing is worse than no check, because it gets
 *      believed. Set LAYOUT_CHECK=skip to opt out deliberately; it then prints
 *      SKIPPED loudly and never claims a pass.
 *   2. No hand-picked route list. It walks `out/` and measures everything it
 *      finds, so a new route cannot quietly escape the gate.
 *
 * KNOWN LIMIT, stated rather than hidden: this detects overflow, not broken
 * composition. A page can measure perfectly while looking wrong — a starved
 * text column is `over = 0`. It also cannot see content clipped by an
 * intermediate `overflow-x: hidden` wrapper, because a scroll container between
 * root and content hides the overflow from documentElement.scrollWidth
 * (root-level clipping does not, which is the common case). Neither is
 * something a release gate can decide; both need eyes on the render.
 */
import { createServer } from "node:http";
import { builtRoutes } from "./built-routes.mjs";
import { waitForHierarchy } from "./hierarchy-ready.mjs";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "out");

// 721 and 860 are here on purpose. They are the two widths where this
// stylesheet flips from its phone layout to its rail layout, and where a
// 200px plate used to starve the text column to 209px. A gate that only tests
// 390/768/1440 walks straight past the discontinuity: 768 and 1024 both looked
// acceptable, so the composition broke in the gap between them without anyone
// noticing. Round breakpoints are not where a layout breaks.
const WIDTHS = [
  { w: 390, h: 844, label: "phone" },
  { w: 721, h: 900, label: "rail-start" },
  { w: 860, h: 900, label: "mid-rail" },
  { w: 1024, h: 1000, label: "tablet" },
  { w: 1440, h: 1000, label: "desktop" },
];

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].filter(Boolean);

const CHROME = CHROME_CANDIDATES.find((c) => existsSync(c));

// ------------------------------------------------------------------ exit paths
const skip = process.env.LAYOUT_CHECK === "skip";
if (skip) {
  console.error(
    "\n  !! LAYOUT CHECK SKIPPED (LAYOUT_CHECK=skip) — no overflow measurement was made.\n" +
      "     This is NOT a pass. Do not report this run as layout-clean.\n",
  );
  process.exit(0);
}
if (!CHROME) {
  console.error(
    "\nFAIL — layout gate could not measure.\n" +
      "  No Chrome binary found. Tried:\n" +
      CHROME_CANDIDATES.map((c) => `    ${c}`).join("\n") +
      "\n  Set CHROME_PATH=/path/to/chrome, or LAYOUT_CHECK=skip to opt out deliberately.\n",
  );
  process.exit(1);
}

// ---------------------------------------------------------------- static server
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".mp3": "audio/mpeg",
};

// Served from the same origin as the pages it measures, so the iframe is
// same-origin and its layout is readable. Never written into out/, so a failed
// run leaves no debris in the build directory.
const HARNESS = `<!doctype html><meta charset="utf-8"><title>layout probe</title>
<style>html,body{margin:0;padding:0;background:#000}iframe{border:0;display:block}</style>
<iframe id="f"></iframe><pre id="out"></pre>
<script>
var WIDTHS = __WIDTHS__;
const f = document.getElementById('f');
var out = document.getElementById('out');
// Surface our own faults instead of dying silently. A harness that throws
// looks exactly like a harness that timed out, and that ambiguity is how a
// gate ends up reporting "clean" when it actually measured nothing.
// Sentinels are assembled at runtime. --dump-dom serialises this <script> into
// the DOM we later regex, so a literal 'RESULTS:' written here would match its
// own source and be mistaken for a result. Split the string; it never appears
// verbatim in the markup.
var TAG_OK = 'RESULT' + 'S:';
var TAG_ERR = 'RESULT' + 'S:ERROR:';

window.onerror = function (msg, src, line, col, err) {
  out.textContent = TAG_ERR + (err && err.stack ? err.stack : msg) +
    ' @' + line + ':' + col + ' src=' + String(src).slice(0, 80);
  return true;
};

var TOKEN = 0;
function measureOne(route, w, h, cb) {
  // The iframe can fire load more than once for one measurement, and a stale
  // run must never call back: after the iframe navigates, the captured
  // document is gone. "done" keeps one measurement from being reported
  // twice — a gate that claims to have measured more than it promised is a
  // false measurement.
  var token = ++TOKEN;
  var done = false;
  function finish(rec) {
    if (done) return;
    done = true;
    cb(rec);
  }
  var setSrc = function () {
    f.style.width = w + 'px'; f.style.height = h + 'px';
    f.onload = function () {
      (${waitForHierarchy.toString()})(
        function () {
          var d = f.contentDocument;
          if (route === '/section/?n=256' && !d?.querySelector('.legal-reader .law-text')) return null;
          return d;
        },
        function (d) { finish(measure(route, w, d)); },
        function (error) { finish({ route: route, w: w, error: error }); },
        function () { return token === TOKEN; }
      );
    };
    f.src = route;
  };
  setSrc();
}

function measure(route, w, d) {
  var win = d.defaultView;
  var vw = d.documentElement.clientWidth;
  var sw = d.documentElement.scrollWidth;
  var rec = { route: route, w: w, label: labelOf(w), clientWidth: vw, scrollWidth: sw, over: sw - vw, culprits: [] };
  if (vw === 0) { rec.error = 'clientWidth 0 — page did not lay out'; return rec; }

  // Keep the scene and first useful action together within a phone screen.
  if (w === 390 && route === '/') {
    var cover = d.querySelector('main .home-cover');
    var coverArt = cover && cover.querySelector('img');
    var coverLink = cover && cover.querySelector('.hero-cta');
    var coverBounds = cover && cover.getBoundingClientRect();
    var artBounds = coverArt && coverArt.getBoundingClientRect();
    var linkBounds = coverLink && coverLink.getBoundingClientRect();
    if (!artBounds || artBounds.width < coverBounds.width * 0.68) rec.openingError = 'Tikky does not fill the home cover';
    else if (!linkBounds || linkBounds.height < 44 || linkBounds.height > 52 || linkBounds.bottom > 510) rec.openingError = 'home study link does not fit the foreground';
  }
  if (route === '/memory/') {
    var recall = d.querySelector('.palace-recall');
    var mainAction = recall && recall.querySelector('.palace-reveal.primary');
    var question = recall && recall.querySelector('.palace-prompt');
    var answer = recall && recall.querySelector('#palace-answer');
    var cue = recall && recall.querySelector('.palace-story');
    var picture = recall && recall.querySelector('.palace-picture');
    var visibleActions = Array.from(d.querySelectorAll('main .primary')).filter(function (action) {
      return action.getClientRects().length > 0;
    });
    if (!mainAction || !question || !answer || answer.getClientRects().length) {
      rec.openingError = 'memory room reveals the rule before the learner asks for it';
    } else if (visibleActions.length !== 1 || d.querySelector('main .crumbs, main .page-back')) {
      rec.openingError = 'memory room has a competing action or duplicate wayfinding';
    } else {
      var revealBounds = mainAction.getBoundingClientRect();
      var questionBounds = question.getBoundingClientRect();
      var gap = revealBounds.top - questionBounds.bottom;
      if (gap < 0 || gap > 12 || revealBounds.bottom > win.innerHeight) {
        rec.openingError = 'memory question and reveal action are separated';
      } else if (w === 390 && (!picture || !cue || picture.getBoundingClientRect().width < 180 ||
        questionBounds.width < recall.getBoundingClientRect().width - 1 ||
        cue.getBoundingClientRect().top < picture.getBoundingClientRect().bottom ||
        questionBounds.top < cue.getBoundingClientRect().bottom)) {
        rec.openingError = 'memory puzzle and question lose their reading width or order';
      }
    }
  }
  if (w === 390 && route === '/flashcards/') {
    var front = d.querySelector('.flashcard-question');
    var flip = front && front.querySelector('[aria-controls="flashcard-answer"]');
    var back = front && front.querySelector('#flashcard-answer');
    if (!flip || !back || back.childElementCount || !back.hidden ||
      !flip.classList.contains('primary') || flip.getBoundingClientRect().bottom > win.innerHeight) {
      rec.openingError = 'flashcard starts with a buried reveal or an exposed answer';
    }
  }
  if (w === 390 && route === '/amend/') {
    var scenario = d.querySelector('.journey-chapter h2');
    var detour = d.querySelector('main a[href="/civic/"]');
    var scenarioTop = scenario && scenario.getBoundingClientRect().top;
    if (!scenario || scenarioTop > 390) {
      rec.openingError = 'amendment scenario starts too low (' + Math.round(scenarioTop) + 'px)';
    } else if (detour && detour.getBoundingClientRect().top < scenarioTop) {
      rec.openingError = 'amendment opening puts a detour before the scenario';
    }
  }
  if (route === '/cheatsheet/' && (w === 721 || w === 860)) {
    var diagramTopics = d.querySelector('.cheatsheet-tabs');
    if (!diagramTopics || diagramTopics.getBoundingClientRect().height > 128) {
      rec.openingError = 'diagram topics wrap into tall, narrow buttons';
    }
  }
  if (route === '/section/?n=256') {
    var law = d.querySelector('.legal-reader .law-text');
    var lookup = d.querySelector('#section-search');
    var listen = d.querySelector('.legal-reader .column-audio summary');
    if (!law || !lookup || lookup.getClientRects().length || !listen) {
      rec.openingError = 'selected section is missing its law or compact lookup controls';
    } else {
      var textTop = law.getBoundingClientRect().top;
      if (textTop > 460 || listen.getBoundingClientRect().bottom > textTop + 2) {
        rec.openingError = 'selected section buries its text or listening control';
      }
    }
  }
  if (w === 390 && ['/library/', '/practice/', '/tikki/'].includes(route)) {
    var opening = d.querySelector(route === '/tikki/' ? 'main .tikki-hero' : 'main .study-opening');
    var art = opening && opening.querySelector('img');
    var start = opening && opening.querySelector('.primary');
    var actionLimit = route === '/tikki/' ? 560 : 420;
    if (!art || art.getBoundingClientRect().width < 100) rec.openingError = 'Tikki does not lead the opening';
    else if (!start || start.getBoundingClientRect().bottom > actionLimit) rec.openingError = 'primary action below ' + actionLimit + 'px';
    else if (route === '/library/' || route === '/practice/') {
      var href = route === '/library/' ? '/news/' : '/exam/';
      var options = d.querySelectorAll('main a[href="' + href + '"]');
      if (options.length !== 1 || options[0].getBoundingClientRect().bottom > 720) rec.openingError = href + ' must appear once and end by 720px';
    }
  }

  if (route === '/') {
    var groups = d.querySelectorAll('.engine-links, .reference-nav');
    for (var group of groups) {
      var links = Array.from(group.querySelectorAll('a'));
      var bounds = group.getBoundingClientRect();
      var lead = group.previousElementSibling;
      var description = lead && (lead.matches('p') ? lead : lead.querySelector('p'));
      if (description && bounds.top - description.getBoundingClientRect().bottom > 8) rec.openingError = 'home study action is too far from its description';
      if (links.length !== 3) rec.openingError = 'home study group is missing a destination';
      else if (bounds.height > 100) rec.openingError = 'home study links occupy more than two compact rows';
      else if (links.some(function (link) { return link.getBoundingClientRect().height < 44; })) rec.openingError = 'home study target is too short';
      else {
        var first = links[0].getBoundingClientRect();
        var second = links[1].getBoundingClientRect();
        var third = links[2].getBoundingClientRect();
        if (Math.abs(second.top - third.top) > 1) rec.openingError = 'home secondary links are separated into spare rows';
        if (second.top - first.bottom > 4) rec.openingError = 'home related link rows are too far apart';
      }
    }
  }

  if (route === '/' && w === 390 && d.querySelector('footer').getBoundingClientRect().height > 128) {
    rec.openingError = 'home footer uses spare rows for related information';
  }

  // Cold-visit check. This gate loads every route with empty localStorage, which
  // is precisely when an all-zero progress readout is a defect: a first-time
  // reader has studied nothing, so "0/279" states nothing they can act on. It
  // shipped on the homepage (f760258), then survived again on every other page
  // in Shell.tsx, because a hand fix in one file is not a law. Measured here
  // rather than pattern-matched in the source, because a source regex cannot
  // tell a counter that is zero from an interactive slider that merely reads
  // like one — an earlier static attempt flagged 5 of 6 sites falsely.
  var strip = d.querySelector('.nav-progress, .home-pulse');
  if (strip) {
    var counters = strip.querySelectorAll('b, output, strong, span');
    var sawNumber = false;
    var allZero = true;
    for (var q = 0; q < counters.length; q++) {
      var txt = String(counters[q].textContent || '');
      // A bare denominator is not a counter. Home renders the total in its own
      // element (a span holding {met} followed by a b holding /279), and the
      // sweep visits that b separately. Its text "/279" has no digit before the
      // slash, so it misses the fraction regex, falls to the bare-number branch
      // and reads as 279, which clears allZero and hides the exact defect this
      // check exists to catch. The parent span already carries the full "0/279".
      if (txt.trim().charAt(0) === '/') continue;
      // Read the NUMERATOR of each fraction, not the digits of the whole string:
      // "0/279" must count as zero, and testing the raw digits reports it as 279.
      var fracs = txt.match(/(\\d+)\\s*\\/\\s*\\d+/g);
      if (fracs) {
        for (var fq = 0; fq < fracs.length; fq++) {
          var num = Number(String(fracs[fq]).split('/')[0].trim());
          sawNumber = true;
          if (num !== 0) { allZero = false; break; }
        }
      } else {
        var bare = txt.match(/\\d+/g);
        if (bare) {
          for (var bq = 0; bq < bare.length; bq++) {
            sawNumber = true;
            if (Number(bare[bq]) !== 0) { allZero = false; break; }
          }
        }
      }
      if (!allZero) break;
    }
    // A pulse reporting no numbers at all is not a zero readout.
    if (sawNumber && allZero) {
      rec.zeroStrip = String(strip.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
    }
  }

  // The same defect one level out: the pulse bar's counters were gated in
  // f760258, but the <section class="home-pulse"> around them was not, so a
  // first visit got an empty box carrying a 16px pad, a bottom rule and an
  // aria-label announcing a "study pulse" that contained nothing. A labelled
  // landmark region that renders with no content is the defect; gate the
  // wrapper, not just what sits inside it.
  var emptyLabelled = 0;
  var regions = d.querySelectorAll('section[aria-label], nav[aria-label], aside[aria-label]');
  var PAINTED = /^(IMG|SVG|CANVAS|VIDEO|AUDIO|IFRAME|INPUT|SELECT|TEXTAREA|OBJECT|EMBED|PICTURE)$/;
  // "has children" is not "has content". A section holding one empty bordered
  // div is still a painted box with nothing in it, and it still announces its
  // aria-label to a screen reader. Recurse instead of counting children.
  function hasContent(node) {
    if (String(node.textContent || '').trim()) return true;
    for (var n = 0; n < node.children.length; n++) {
      var kid = node.children[n];
      if (PAINTED.test(kid.tagName)) return true;
      var kcs = win.getComputedStyle(kid);
      if (kcs && kcs.backgroundImage && kcs.backgroundImage !== 'none') return true;
      if (hasContent(kid)) return true;
    }
    return false;
  }
  for (var ri = 0; ri < regions.length; ri++) {
    if (!hasContent(regions[ri])) emptyLabelled++;
  }
  if (emptyLabelled > 0) rec.emptyRegions = emptyLabelled;

  if (sw > vw + 1) {
    var all = d.querySelectorAll('*'), found = [];
    for (var k = 0; k < all.length; k++) {
      var el = all[k], r = el.getBoundingClientRect();
      if (!(r.width && r.right > vw + 1)) continue;
      var kidBad = false;
      for (var c = 0; c < el.children.length; c++) {
        var kr = el.children[c].getBoundingClientRect();
        if (kr.width && kr.right > vw + 1) { kidBad = true; break; }
      }
      if (kidBad) continue;
      found.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 48),
        w: Math.round(r.width),
        right: Math.round(r.right),
        text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 36)
      });
    }
    found.sort(function (a, b) { return b.right - a.right; });
    rec.culprits = found.slice(0, 4);
  }
  return rec;
}

function labelOf(w) {
  for (var i = 0; i < WIDTHS.length; i++) if (WIDTHS[i].w === w) return WIDTHS[i].label;
  return String(w);
}

function run() {
  var routes = JSON.parse(decodeURIComponent(location.search.slice(1).split('=')[1] || '[]'));
  var results = [];
  var i = 0, j = 0;
  function step() {
    if (i >= routes.length) {
      out.textContent = TAG_OK + JSON.stringify(results);
      return;
    }
    var W = WIDTHS[j];
    measureOne(routes[i], W.w, W.h, function (rec) {
      results.push(rec);
      j++;
      if (j >= WIDTHS.length) { i++; j = 0; }
      setTimeout(step, 30);
    });
  }
  // Keep the document itself from ever being the thing that scrolls.
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
  step();
}
run();
</script>`;

const server = createServer((req, res) => {
  // Normalise before touching the filesystem. `path.join` collapses "..", so
  // an un-normalised url let /../package.json read outside out/.
  const raw = decodeURIComponent((req.url || "/").split("?")[0]);
  const url = path.posix.normalize(raw).replace(/\/+$/, "") || "/";
  if (url.includes("..")) {
    res.writeHead(400);
    return res.end("bad path");
  }
  if (url === "/_layout-probe") {
    res.writeHead(200, { "content-type": MIME[".html"] });
    return res.end(HARNESS.replace("__WIDTHS__", JSON.stringify(WIDTHS)));
  }
  for (const c of [
    path.join(OUT, url),
    path.join(OUT, url, "index.html"),
    path.join(OUT, url + ".html"),
  ]) {
    try {
      if (existsSync(c) && readFileSync(c)) {
        res.writeHead(200, { "content-type": MIME[path.extname(c)] || "application/octet-stream" });
        return res.end(readFileSync(c));
      }
    } catch {
      /* not a file — try the next candidate */
    }
  }
  const nf = path.join(OUT, "404.html");
  if (existsSync(nf)) {
    res.writeHead(404, { "content-type": MIME[".html"] });
    return res.end(readFileSync(nf));
  }
  res.writeHead(404);
  res.end("not found");
});

const routes = await builtRoutes(OUT);
if (routes.length === 0) {
  console.error("\nFAIL — layout gate found no built routes in out/. Nothing was measured.\n");
  process.exit(1);
}
// A selected provision has a different first task from the bare search page.
if (routes.includes("/section/")) routes.push("/section/?n=256");

const expected = routes.length * WIDTHS.length;
const port = await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => resolve(server.address().port));
});
const prof = `${tmpdir()}/layoutgate-${process.pid}-${Date.now()}`;

/**
 * Chrome is not reliably reaped by execFile: killing the direct child leaves its
 * helper processes behind, and a profile directory behind that. Repeated gate
 * runs then stack up — measured at 380 orphaned Chrome processes and a load
 * average above 100, which made later runs so slow they looked hung. Clean the
 * profile on every exit path.
 */
let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  try {
    rmSync(prof, { recursive: true, force: true });
  } catch {
    /* best effort; a stray profile must never fail the gate */
  }
}
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { cleanup(); process.exit(130); });

let dom = "";
try {
  dom = await new Promise((resolve, reject) => {
    execFile(
      CHROME,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        `--user-data-dir=${prof}`,
        "--virtual-time-budget=120000",
        "--dump-dom",
        `http://127.0.0.1:${port}/_layout-probe?r=${encodeURIComponent(JSON.stringify(routes))}`,
      ],
      { maxBuffer: 128 * 1024 * 1024, timeout: 300000, killSignal: "SIGKILL" },
      (err, stdout) => {
        // The exit code is not the verdict. A browser that was taken down by
        // the teardown watchdog AFTER it dumped the DOM still measured the
        // page, and throwing that measurement away would be exactly the kind
        // of false negative this gate exists to avoid. The measurement is the
        // results in the output, not the browser's exit status.
        if (stdout && /RESULTS:/.test(stdout)) return resolve(stdout);
        reject(new Error(err ? err.message : "Chrome produced no measurement"));
      },
    );
  });
} catch (e) {
  server.close();
  cleanup();
  console.error(`\nFAIL — layout gate could not measure: Chrome failed (${e.message}).\n`);
  process.exit(1);
}
server.close();
cleanup();

const m = /RESULTS:(\[.*?\])(?:<\/pre>|$)/s.exec(dom);
const harnessError = /RESULTS:ERROR:([\s\S]*?)(?:<\/pre>|$)/.exec(dom);
if (harnessError) {
  console.error(
    `\nFAIL — layout gate harness threw. Nothing was verified.\n${harnessError[1].trim()}\n`,
  );
  process.exit(1);
}
if (!m) {
  console.error(
    "\nFAIL — layout gate could not measure: the probe never reported results.\n" +
      "  The harness did not finish inside the virtual-time budget. Chrome may have\n" +
      "  failed to start, or the page count is too high. Nothing was verified.\n",
  );
  process.exit(1);
}

let results;
try {
  results = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
} catch (e) {
  console.error(`\nFAIL — layout gate could not parse its own results: ${e.message}\n`);
  process.exit(1);
}

// The self-check that keeps this honest: prove we measured what we intended.
if (results.length !== expected) {
  console.error(
    `\nFAIL — layout gate is under-measuring.\n` +
      `  Expected ${expected} measurements (${routes.length} routes x ${WIDTHS.length} widths), got ${results.length}.\n` +
      `  A gate that silently measures fewer pages than it claims is not a gate.\n`,
  );
  process.exit(1);
}
const errored = results.filter((r) => r.error);
if (errored.length) {
  console.error(`\nFAIL — layout gate could not lay out ${errored.length} page(s):`);
  for (const e of errored.slice(0, 8)) console.error(`  ✗ ${e.route} @${e.w} — ${e.error}`);
  process.exit(1);
}

const openingErrors = results.filter((r) => r.openingError);
if (openingErrors.length) {
  for (const r of openingErrors) console.error(`FAIL — ${r.route} @${r.w}px — ${r.openingError}`);
  process.exit(1);
}

const zeroStrips = results.filter((r) => r.zeroStrip);
if (zeroStrips.length) {
  console.error(
    `\nFAIL — ${zeroStrips.length} page/width combination(s) show an all-zero progress readout to a first-time reader:\n`,
  );
  for (const z of zeroStrips) {
    console.error(`  ✗ ${z.route} @${z.w}px (${z.label}) — "${z.zeroStrip}"`);
  }
  console.error(
    "\n  A first-time reader has studied nothing, so a row of zeros states nothing they can\n" +
      "  act on. Gate the readout on the data being non-zero, the way Home.tsx and Shell.tsx\n" +
      "  already do: `known.met > 0 || due > 0 || notes > 0`.\n",
  );
  process.exit(1);
}

const emptyRegions = results.filter((r) => r.emptyRegions);
if (emptyRegions.length) {
  console.error(
    `\nFAIL — ${emptyRegions.length} page/width combination(s) render a labelled landmark region with nothing in it:\n`,
  );
  for (const e of emptyRegions) {
    console.error(`  ✗ ${e.route} @${e.w}px (${e.label}) — ${e.emptyRegions} empty region(s)`);
  }
  console.error(
    "\n  An empty section[aria-label] announces itself to screen readers and still paints its\n" +
      "  padding and rules. Gate the wrapper on the same condition as its contents.\n",
  );
  process.exit(1);
}

const overflow = results.filter((r) => r.over > 1);
if (overflow.length) {
  console.error(`\nFAIL — ${overflow.length} page/width combination(s) scroll sideways:\n`);
  for (const o of overflow) {
    console.error(`  ✗ ${o.route} @${o.w}px (${o.label}) — ${o.clientWidth}px wide, content reaches ${o.scrollWidth}px (+${o.over})`);
    for (const c of o.culprits) {
      console.error(`      <${c.tag} class="${c.cls}"> width ${c.w}px, right edge ${c.right}px  "${c.text}"`);
    }
  }
  console.error(
    "\n  Usual cause: a grid track written `1fr` (which is `minmax(auto,1fr)`) or a\n" +
      "  `nowrap` child. Use `minmax(0, 1fr)` so the track can shrink below content width.\n",
  );
  process.exit(1);
}

console.log(
  `  · layout: ${results.length} measurements across ${routes.length} routes at ` +
    `${WIDTHS.map((w) => w.w).join("/")}px — no horizontal overflow, no all-zero readouts, no empty labelled regions`,
);
