import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

// Issues #278, #279, #280: what the WebGL bridge draws lines up with the SVG
// axes for any domain and plot shape, before and after a resize, in the layer's
// color. Runs on the production bundle; positions are read from a screenshot.

let server: Server;
let baseUrl: string;

test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url || "/", "http://localhost").pathname);
    const relative = normalize(pathname).replace(/^(\.\.[/\\])+/, "").replace(/^[/\\]/, "");
    try {
      const body = await readFile(join(process.cwd(), relative));
      const extension = extname(relative);
      res.writeHead(200, { "content-type": extension === ".js" ? "text/javascript" : extension === ".css" ? "text/css" : "text/html" });
      res.end(body);
    } catch (_) {
      res.writeHead(404);
      res.end("not found");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind");
  baseUrl = "http://127.0.0.1:" + address.port;
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

// The page's color at data positions, located by the SVG plot area and its scales.
async function colorsAt(page: Page, at: number[][]): Promise<number[][]> {
  const png = (await page.screenshot()).toString("base64");
  return page.evaluate(async ({ src, at }) => {
    const { width, margin, xScale, yScale, svg } = (window as any).chart;
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const rect = svg.node().getBoundingClientRect();
    const scale = rect.width / width;
    return at.map(([x, y]) => {
      const px = rect.left + scale * (margin.left + xScale(x));
      const py = rect.top + scale * (margin.top + yScale(y));
      // The strongest color within a pixel, so a 1 px line still counts.
      const pixels = context.getImageData(Math.round(px) - 1, Math.round(py) - 1, 3, 3).data;
      let best = [255, 255, 255], chroma = -1;
      for (let i = 0; i < pixels.length; i += 4) {
        const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
        const c = Math.max(...rgb) - Math.min(...rgb);
        if (c > chroma) { chroma = c; best = rgb; }
      }
      return best;
    });
  }, { src: "data:image/png;base64," + png, at });
}

const isColored = (rgb: number[]) => Math.max(...rgb) - Math.min(...rgb) > 40;

// Line and area step down at x = 50, so a horizontal shift shows as well.
const step = [{ x: 0, y: 73 }, { x: 50, y: 73 }, { x: 50, y: 33 }, { x: 100, y: 33 }];
const CASES = [
  { kind: "scatter", rows: [{ x: 23, y: 23 }, { x: 83, y: 63 }], marked: [[23, 23], [83, 63]], empty: [[23, 63], [83, 23], [50, 50]] },
  { kind: "line", rows: step, marked: [[10, 73], [47, 73], [50, 53], [53, 33], [90, 33]], empty: [[53, 73], [47, 33], [46, 53], [54, 53]] },
  { kind: "area", rows: step, marked: [[10, 68], [48, 68], [52, 28], [90, 5]], empty: [[52, 68], [90, 38], [10, 78]] }
];

for (const { kind, rows, marked, empty } of CASES) {
  test(`WebGL ${kind} lines up with the axes before and after a resize`, async ({ page }) => {
    await page.goto(`${baseUrl}/tests/playwright/fixtures/webgl-export.html?kind=${kind}&domain=0,100`);
    await page.waitForFunction(() => (window as any).ready);
    await page.evaluate((r) => (window as any).deliver(r), rows);

    for (const size of [null, [420, 460], [760, 320]]) {
      if (size) {
        await page.evaluate(([w, h]) => {
          document.getElementById("chart")!.style.width = w + "px";
          (window as any).chart.resize(w, h);
        }, size);
      }
      await page.waitForTimeout(700);
      expect((await colorsAt(page, marked)).map(isColored)).toEqual(marked.map(() => true));
      expect((await colorsAt(page, empty)).map(isColored)).toEqual(empty.map(() => false));
      expect(await page.evaluate(() => {
        const canvas = document.querySelector(".myIO-webgl-overlay canvas")!.getBoundingClientRect();
        const overlay = document.querySelector(".myIO-webgl-overlay")!.getBoundingClientRect();
        return Math.max(Math.abs(canvas.width - overlay.width), Math.abs(canvas.height - overlay.height));
      })).toBeLessThan(1);
    }

    // The layer is #E69F00; the area fill is 35% of it on white.
    const [rgb] = await colorsAt(page, [marked[0]]);
    const expected = kind === "area" ? [246, 221, 166] : [230, 159, 0];
    expect(Math.max(...rgb.map((v, i) => Math.abs(v - expected[i])))).toBeLessThan(kind === "line" ? 90 : 12);
  });
}

test("WebGL scatter draws the newest of overlapping updates, colored by category", async ({ page }) => {
  await page.goto(`${baseUrl}/tests/playwright/fixtures/webgl-export.html?kind=scatter&domain=0,100`);
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(() => {
    const { deliver, chart } = window as any;
    deliver([{ x: 50, y: 50, color: "a" }]);
    deliver([{ x: 23, y: 63, color: "a" }, { x: 83, y: 23, color: "b" }]);
    chart.emit("resize", {});
  });
  await page.waitForTimeout(700);
  const [first, second, stale] = await colorsAt(page, [[23, 63], [83, 23], [50, 50]]);
  expect([first, second, stale].map(isColored)).toEqual([true, true, false]);
  expect(first).not.toEqual(second);
});
