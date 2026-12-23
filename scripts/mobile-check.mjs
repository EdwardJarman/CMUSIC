import { chromium as browserType } from "playwright";
import { createServer } from "node:http";
import { readFileSync, mkdirSync } from "node:fs";

const server = createServer((_, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(readFileSync("dist/index.html"));
}).listen(5148);

const browser = await browserType.launch({
  args: ["--no-sandbox", "--disable-gpu"],
});

const viewports = [
  { name: "iphone15-852x393", width: 852, height: 393 },
  { name: "iphone15promax-932x430", width: 932, height: 430 },
  { name: "androidcompact-800x360", width: 800, height: 360 },
  { name: "iphoneSE-667x375", width: 667, height: 375 },
];

const out = process.env.SHOTS_DIR || "/tmp/mobile-shots";
mkdirSync(out, { recursive: true });

try {
  for (const vp of viewports) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.setDefaultTimeout(15000);
    await page.goto("http://localhost:5148");
    await page.waitForSelector(".clip", { timeout: 15000 });

    // 1. Studio default (Arrangement + Mixer dock)
    if (await page.locator("aside").count()) {
      await page.locator('button[title="Browser (F2)"]').first().click();
      await page.waitForSelector("aside", { state: "detached" });
    }
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${out}/${vp.name}-studio.png` });

    // 2. Studio browser drawer open
    await page.locator('button[title="Browser (F2)"]').first().click();
    await page.waitForSelector("aside");
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${vp.name}-studio-browser.png` });
    await page.locator(".mobile-browser-backdrop").click({
      position: { x: vp.width - 20, y: 200 },
    });
    await page.waitForSelector("aside", { state: "detached" });

    // 3. Synth & Beats
    await page.getByText("Synth & Beats", { exact: true }).first().click();
    await page.waitForSelector(".sonora-root");
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${vp.name}-sonora-synth.png` });

    // 4. Sonora samples drawer
    await page.getByText("Samples", { exact: true }).first().click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${vp.name}-sonora-browser.png` });
    await page.getByText("Samples", { exact: true }).first().click();
    await page.waitForTimeout(200);

    // 5. Beat Maker pads
    await page.getByRole("tab", { name: "Beat Maker" }).click();
    await page.waitForSelector(".sonora-pad");
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${vp.name}-sonora-steps.png` });

    // 6. Keyboard expanded
    const keyHead = page.locator(".sonora-keybed").count();
    if ((await keyHead) === 0) {
      const expand = page.locator(".sonora-keybed, .sonora-root button:has(svg.lucide-chevron-down)").last();
      if (await expand.count()) await expand.click();
      await page.waitForTimeout(250);
    }
    await page.screenshot({ path: `${out}/${vp.name}-sonora-keys.png` });

    // Overflow sanity
    const overflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      scrollH: document.documentElement.scrollHeight,
      clientH: document.documentElement.clientHeight,
    }));
    console.log(vp.name, "overflow:", JSON.stringify(overflow), "errors:", errors.length ? errors : "none");
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log("screens ->", out);
