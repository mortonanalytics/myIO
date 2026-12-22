import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

// Issue #276: an exported file holds what the WebGL bridge drew, at the same
// place in the plot, under the axes and reference lines. Runs on the production
// bundle at device pixel ratio 2 with the chart scaled by CSS.

let server: Server;
let baseUrl: string;

test.use({ deviceScaleFactor: 2 });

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

// Which plot fractions (0-1 from the plot's top left) carry the mark's color
// within `radius` pixels. The axes, grid and reference lines are all grey.
async function markAt(page: Page, png: Buffer, at: number[][], radius: number): Promise<boolean[]> {
  return page.evaluate(async ({ src, at, radius }) => {
    const { width, margin, height } = (window as any).chart;
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const scale = image.width / width;
    return at.map(([fx, fy]) => {
      const x = Math.round(scale * (margin.left + fx * (width - margin.left - margin.right)));
      const y = Math.round(scale * (margin.top + fy * (height - margin.top - margin.bottom)));
      const pixels = context.getImageData(x - radius, y - radius, 2 * radius + 1, 2 * radius + 1).data;
      for (let i = 0; i < pixels.length; i += 4) {
        const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
        if (Math.max(...rgb) - Math.min(...rgb) > 40) return true;
      }
      return false;
    });
  }, { src: "data:image/png;base64," + png.toString("base64"), at, radius });
}

// `marked` and `empty` are plot fractions; the area at (0.25, 0.75) lies under the
// horizontal reference line, so that pixel is grey.
const CASES = [
  { kind: "scatter", rows: [{ x: 0, y: 0.5 }], marked: [[0.5, 0.25]], empty: [[0.5, 0.9], [0.25, 0.25]] },
  { kind: "line", rows: [{ x: -1, y: 0.5 }, { x: 1, y: 0.5 }], marked: [[0.1, 0.25], [0.9, 0.25]], empty: [[0.1, 0.9], [0.9, 0.4]] },
  { kind: "area", rows: [{ x: -1, y: 0.5 }, { x: 1, y: 0.5 }], marked: [[0.1, 0.3], [0.9, 0.9]], empty: [[0.1, 0.2], [0.9, 0.2], [0.25, 0.75]] }
];

for (const { kind, rows, marked, empty } of CASES) {
  test(`saved image contains the WebGL ${kind}`, async ({ page }) => {
    await page.goto(`${baseUrl}/tests/playwright/fixtures/webgl-export.html?kind=${kind}`);
    await page.waitForFunction(() => (window as any).ready);
    // A redraw must replace the drawing before it, and must not vanish when it
    // covers the same pixels.
    for (const delivery of [rows.map((row) => ({ ...row, y: -0.8 })), rows, rows]) {
      await page.evaluate((r) => (window as any).deliver(r), delivery);
      await page.waitForTimeout(500);
    }

    const download = page.waitForEvent("download");
    await page.locator(".myIO-fab").click();
    await page.getByText("Save image", { exact: true }).click();
    const png = await readFile(await (await download).path());

    expect(await markAt(page, png, marked, 2)).toEqual(marked.map(() => true));
    expect(await markAt(page, png, empty, 0)).toEqual(empty.map(() => false));
  });
}
