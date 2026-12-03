const { chromium } = require("../../../../node_modules/@playwright/test");
const fs = require("fs");
const OUT = process.argv[2]; const PHASE = process.argv[3];
fs.mkdirSync(OUT + "/screens", { recursive: true });
const keys = fs.readdirSync("configs").filter(f => f.endsWith(".json")).map(f => f.slice(0, -5));
const base = keys.filter(k => !k.includes("__dark")).sort();
const typeOf = k => k.replace(/_\d+$/, "");
const smallest = {}; for (const k of base) { const t = typeOf(k), n = +k.match(/_(\d+)$/)[1]; if (!smallest[t] || n < smallest[t].n) smallest[t] = { k, n }; }
const URL0 = "http://127.0.0.1:8765/harness.html";
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error("timeout " + ms)), ms))]);
const save = (name, rows) => fs.writeFileSync(OUT + "/" + name, JSON.stringify(rows, null, 1));

async function perf(browser, list) {
  const rows = [];
  for (const k of list) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send("Performance.enable");
    const row = { key: k, type: typeOf(k), n: +k.match(/_(\d+)$/)[1] };
    try {
      await page.goto(URL0);
      Object.assign(row, await withTimeout(page.evaluate(k => __mount(k), k), 90000));
      const s = await withTimeout(page.evaluate(() => __settle(250, 25000)), 60000);
      row.settleMs = s.settleMs; row.settleTimedOut = s.timedOut;
      row.nodesSettled = await page.evaluate(() => document.querySelectorAll("#chart *").length);
      row.canvas = await page.evaluate(() => document.querySelectorAll("#chart canvas").length);
      const m = (await cdp.send("Performance.getMetrics")).metrics; row.heapMB = +(m.find(x => x.name === "JSHeapUsedSize").value / 1e6).toFixed(1);
      const box = await page.evaluate(() => { const r = document.querySelector("#chart svg, #chart canvas").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
      await page.evaluate(() => { window.__fr = []; let last = performance.now(); window.__frOn = true; (function f() { const t = performance.now(); __fr.push(t - last); last = t; if (__frOn) requestAnimationFrame(f); })(); });
      for (let i = 0; i < 40; i++) await page.mouse.move(box.x + box.w * (0.1 + 0.8 * i / 39), box.y + box.h * (0.3 + 0.4 * ((i % 7) / 6)));
      const fr = await page.evaluate(() => { __frOn = false; const a = __fr.slice(2).sort((x, y) => x - y); return { p95: a[Math.floor(a.length * .95)], max: a[a.length - 1] }; });
      row.hoverP95 = +fr.p95.toFixed(1); row.hoverMax = +fr.max.toFixed(1);
      await page.evaluate(() => __resetMut());
      await page.setViewportSize({ width: 900, height: 800 });
      const t0 = Date.now();
      await page.evaluate(() => { const el = document.getElementById("chart"); __chart.resize(el.clientWidth, el.clientHeight); });
      const rs = await withTimeout(page.evaluate(() => __settle(250, 25000)), 60000); row.resizeSettleMs = rs.settleMs; row.resizeAdd = rs.add; row.resizeRem = rs.rem;
      row.errors = (await page.evaluate(() => __errors)).slice(0, 3);
    } catch (e) { row.fail = String(e.message).slice(0, 200); }
    rows.push(row); console.log(JSON.stringify(row)); save("perf.json", rows);
    await ctx.close();
  }
}

function perturbJS() {
  return () => {
    const ch = __chart; const ups = [];
    for (const l of ch.config.layers) {
      if (!Array.isArray(l.data) || !l.data.length) continue;
      const num = Object.keys(l.data[0]).filter(c => typeof l.data[0][c] === "number");
      const xs = [l.mapping && l.mapping.x_var, l.mapping && l.mapping.date, l.mapping && l.mapping.time].filter(Boolean);
      const data = l.data.map((d, i) => { const o = Object.assign({}, d); for (const c of num) if (!xs.includes(c)) o[c] = d[c] * (i % 2 ? 1.3 : 0.8); return o; });
      ups.push({ label: l.label, data });
    }
    ch.updateData(ups); return ups.length;
  };
}

async function anim(browser) {
  const rows = [];
  for (const t of Object.keys(smallest)) {
    const k = smallest[t].k; const row = { type: t, key: k };
    for (const rm of ["no-preference", "reduce"]) {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: rm });
      const page = await ctx.newPage(); const tag = rm === "reduce" ? "rm_" : "";
      try {
        await page.goto(URL0); await page.evaluate(k => __mount(k), k);
        row[tag + "init"] = await withTimeout(page.evaluate(() => __settle()), 60000);
        await page.evaluate(() => __resetMut()); const nUp = await page.evaluate(perturbJS());
        row[tag + "update"] = Object.assign({ layers: nUp }, await withTimeout(page.evaluate(() => __settle()), 60000));
        if (rm === "reduce") {
          await page.evaluate(() => __resetMut());
          await page.evaluate(() => { const it = document.querySelector("#chart .myIO-inline-legend-item[role=switch]"); if (it) it.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
          row.rm_legendOff = await withTimeout(page.evaluate(() => __settle()), 60000);
          await ctx.close(); continue;
        }
        await page.evaluate(() => __resetMut());
        await page.evaluate(() => __chart.updateOptions(__chart.config.layers.map(l => ({ label: l.label, options: {} }))));
        row.optionsNoop = await withTimeout(page.evaluate(() => __settle()), 60000);
        await page.evaluate(() => __resetMut());
        await page.evaluate(() => __chart.resize(600, 400));
        row.resize = await withTimeout(page.evaluate(() => __settle(400)), 60000);
        const has = await page.evaluate(() => !!document.querySelector("#chart .myIO-inline-legend-item[role=switch]"));
        row.legendInline = has;
        if (has) {
          for (const nm of ["legendOff", "legendOn"]) {
            await page.evaluate(() => __resetMut());
            await page.evaluate(() => document.querySelector("#chart .myIO-inline-legend-item[role=switch]").dispatchEvent(new MouseEvent("click", { bubbles: true })));
            row[nm] = await withTimeout(page.evaluate(() => __settle()), 60000);
          }
        }
        await page.evaluate(() => __resetMut());
        await page.evaluate(() => { const x = JSON.parse(JSON.stringify(__x)); const el = document.getElementById("chart"); __chart.destroy(); d3.select(el).selectAll("*").remove(); __chart = new myIOchart({ element: el, config: x.config, width: 600, height: 400 }); });
        row.shinyRerender = await withTimeout(page.evaluate(() => __settle()), 60000);
        await page.evaluate(() => { __chart.destroy(); window.__raf = 0; });
        await page.waitForTimeout(1200);
        row.leak = await page.evaluate(() => ({ rafAfterDestroy: __raf, liveIntervals: __intervals.size }));
        row.errors = (await page.evaluate(() => __errors)).slice(0, 3);
      } catch (e) { row[tag + "fail"] = String(e.message).slice(0, 200); }
      await ctx.close();
    }
    rows.push(row); console.log(JSON.stringify(row)); save("animations.json", rows);
  }
}

async function mobile(browser) {
  const rows = [];
  for (const t of Object.keys(smallest)) {
    const k = smallest[t].k; const row = { type: t, key: k };
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
    try {
      await page.goto(URL0); await page.evaluate(k => __mount(k), k); await page.evaluate(() => __settle());
      Object.assign(row, await page.evaluate(() => {
        const el = document.getElementById("chart"), svg = el.querySelector("svg"); const vw = window.innerWidth;
        const R = e => e.getBoundingClientRect();
        const ov = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
        const collide = els => { const ts = els.filter(e => e.textContent.trim() && R(e).width > 0).map(R); let c = 0; for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) if (ov(ts[i], ts[j])) c++; return { n: ts.length, overlaps: c }; };
        const out = {};
        out.docOverflowX = document.documentElement.scrollWidth > vw;
        out.svgW = svg ? Math.round(R(svg).width) : null;
        const ticks = Array.from(el.querySelectorAll(".tick text"));
        out.tickText = collide(ticks);
        out.allText = collide(Array.from(el.querySelectorAll("svg text")));
        const sr = svg ? R(svg) : null;
        out.textOutsideSvg = sr ? Array.from(el.querySelectorAll("svg text")).filter(e => { const r = R(e); return e.textContent.trim() && r.width > 0 && (r.left < sr.left - 1 || r.right > sr.right + 1); }).length : null;
        const leg = el.querySelector(".myIO-inline-legend");
        if (leg) { const r = R(leg); out.legendClipped = r.right > sr.right + 1 || r.left < sr.left - 1 || r.bottom > sr.bottom + 1; out.legendItems = leg.querySelectorAll(".myIO-inline-legend-item").length; const hs = Array.from(leg.querySelectorAll(".myIO-inline-legend-hit")).map(h => R(h).height); out.legendHitH = hs.length ? Math.round(Math.min(...hs)) : null; }
        const fab = el.querySelector(".myIO-fab"); if (fab) { const r = R(fab); out.fab = [Math.round(r.width), Math.round(r.height)]; }
        out.svgTouchAction = svg ? getComputedStyle(svg).touchAction : null;
        return out;
      }));
      await page.screenshot({ path: `${OUT}/screens/mobile_${t}.png`, clip: { x: 0, y: 0, width: 390, height: 420 } });
      const pt = await page.evaluate(() => { const el = document.getElementById("chart"); const area = el.querySelector("svg"); if (!area) return null; const marks = Array.from(area.querySelectorAll("circle,rect,path")).filter(m => { const r = m.getBoundingClientRect(); const c = (m.getAttribute("class") || "") + ""; return r.width > 2 && r.height > 2 && r.width < 300 && !/legend|fab|domain|clip|hit|toolTipBox|overlay|background/.test(c) && m.closest("g.tick") == null; }); const m = marks[Math.floor(marks.length / 2)]; if (!m) return null; const r = m.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), cls: m.getAttribute("class") }; });
      const ttState = () => page.evaluate(() => { const tts = Array.from(document.querySelectorAll(".toolTip, .myIO-popover")).filter(e => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0.05 && r.width > 0; }); if (!tts.length) return { visible: false }; const r = tts[0].getBoundingClientRect(); return { visible: true, offscreen: r.left < 0 || r.right > innerWidth || r.top < 0, w: Math.round(r.width) }; });
      if (pt) {
        row.markTapped = pt.cls;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: pt.x, y: pt.y }] }); await page.waitForTimeout(250);
        row.tooltipWhilePressed = await ttState();
        await page.screenshot({ path: `${OUT}/screens/mobile_${t}_press.png`, clip: { x: 0, y: 0, width: 390, height: 520 } });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await page.waitForTimeout(400);
        row.tooltipAfterLift = await ttState();
        await page.evaluate(() => { document.body.style.paddingBottom = "1500px"; window.scrollTo(0, 0); });
        await cdp.send("Input.synthesizeScrollGesture", { x: pt.x, y: 300, yDistance: -250, gestureSourceType: "touch", speed: 1200 });
        await page.waitForTimeout(300); row.pageScrollPxOverChart = await page.evaluate(() => scrollY);
      }
      row.errors = (await page.evaluate(() => __errors)).slice(0, 3);
    } catch (e) { row.fail = String(e.message).slice(0, 200); }
    await ctx.close(); rows.push(row); console.log(JSON.stringify(row)); save("mobile.json", rows);
  }
}

async function polish(browser) {
  const rows = [];
  for (const t of Object.keys(smallest)) {
    for (const dark of [false, true]) {
      const k = smallest[t].k + (dark ? "__dark" : ""); if (!fs.existsSync("configs/" + k + ".json")) continue;
      const ctx = await browser.newContext({ viewport: { width: 760, height: 440 }, colorScheme: dark ? "dark" : "light" });
      const page = await ctx.newPage();
      try {
        await page.goto(URL0); if (dark) await page.evaluate(() => document.body.style.background = "#0d1117");
        await page.evaluate(k => __mount(k), k); await page.evaluate(() => __settle());
        await page.screenshot({ path: `${OUT}/screens/${dark ? "dark" : "light"}_${t}.png` });
        rows.push(Object.assign({ type: t, dark }, await page.evaluate(() => {
          const el = document.getElementById("chart"); const cs = e => getComputedStyle(e);
          const texts = Array.from(el.querySelectorAll("svg text")).filter(e => e.textContent.trim());
          const fonts = {}, sizes = {}, fills = {};
          for (const e of texts) { const s = cs(e); fonts[s.fontFamily] = (fonts[s.fontFamily] || 0) + 1; sizes[s.fontSize] = (sizes[s.fontSize] || 0) + 1; fills[s.fill] = (fills[s.fill] || 0) + 1; }
          return { fonts, sizes, fills, elBg: cs(el).backgroundColor, svgBg: el.querySelector("svg") ? cs(el.querySelector("svg")).backgroundColor : null };
        })));
      } catch (e) { rows.push({ type: t, dark, fail: String(e.message).slice(0, 200) }); }
      await ctx.close();
    }
  }
  save("polish.json", rows); console.log("polish rows", rows.length);
}

async function bundle(browser) {
  const res = [];
  for (const rate of [1, 4]) for (let i = 0; i < 5; i++) {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate }); await page.goto(URL0);
    const v = await page.evaluate(() => ({ evalMs: Math.round(__tbundle1 - __tbundle0), heapMB: +(performance.memory.usedJSHeapSize / 1e6).toFixed(1) }));
    const r = await withTimeout(page.evaluate(() => __mount("bar_100")), 60000);
    res.push(Object.assign({ cpuThrottle: rate, run: i }, v, { bar100PaintMs: r.paintMs })); await ctx.close();
  }
  save("bundle.json", res); console.log(JSON.stringify(res));
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  if (PHASE === "bundle") await bundle(browser);
  if (PHASE === "anim") await anim(browser);
  if (PHASE === "mobile") await mobile(browser);
  if (PHASE === "polish") await polish(browser);
  if (PHASE === "perf") await perf(browser, base);
  await browser.close();
})();
