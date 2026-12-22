import chromium from "@sparticuz/chromium";
import { chromium as browserType } from "playwright";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const server = createServer((_, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(readFileSync("dist/index.html"));
}).listen(5147);
const browser = await browserType.launch({
  executablePath: await chromium.executablePath(),
  args: [
    "--no-sandbox",
    "--disable-gpu",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
try {
  const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    }),
    errors = [];
  page.on("pageerror", (err) => {
    console.error(err);
    errors.push(err);
  });
  page.setDefaultTimeout(16000);
  await page.goto("http://localhost:5147");
  await page.waitForSelector(".clip");
  await page.waitForTimeout(400);
  if (process.env.PREVIEW) await page.screenshot({ path: "preview.png" });
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  assert.equal(await page.locator(".strip").count(), 13);
  await page.keyboard.press("Space");
  await page.waitForTimeout(620);
  await page.waitForFunction(
    () =>
      parseFloat(
        document.querySelector(".master .meter").style.getPropertyValue("--v0"),
      ) > 0,
  );
  await page.getByLabel("BPM").fill("137");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  await page.keyboard.press("Enter");
  await click("Channel Rack");
  await page.getByLabel("Kick step 2", { exact: true }).click();
  await click("Mixer");
  await page.waitForTimeout(750);
  await page.reload();
  await page.waitForSelector(".clip");
  assert.equal(await page.getByLabel("BPM").inputValue(), "137.00");
  await click("Channel Rack");
  assert.ok(
    await page
      .getByLabel("Kick step 2", { exact: true })
      .evaluate((el) => el.style.background),
  );
  await click("File");
  await click("New Project");
  await click("Empty Project");
  await click("Add Track");
  await page.locator(".options").getByText("Deep Kick").click();
  await page.getByLabel("Deep Kick step 1", { exact: true }).click();
  await click("Export");
  const download = page.waitForEvent("download");
  await click("Export WAV");
  const f = readFileSync(await (await download).path());
  assert.equal(f.toString("ascii", 0, 4), "RIFF");
  assert.ok(f.length > 2000000);
  assert.ok(f.slice(44).some((x) => x));
  console.log("Rendered WAV bytes:", f.length);
  await page
    .locator('input[accept="audio/*"]')
    .setInputFiles({ name: "mix.wav", mimeType: "audio/wav", buffer: f });
  await page.waitForSelector(".clip canvas");
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForSelector(".clip canvas");
  assert.equal(await page.locator(".clip").count(), 2);
  await click("Add Track");
  await page.locator(".options").getByText("Aurora").click();
  const row = page
    .locator(".noteRow")
    .filter({ hasText: "D4" })
    .locator("div")
    .first();
  await row.click({ position: { x: 130, y: 6 } });
  assert.equal(await page.locator(".noteRow i").count(), 2);
  const note = await row.locator("i").first().boundingBox();
  assert.ok(note);
  await page.mouse.move(note.x + 5, note.y + 6);
  await page.mouse.down();
  await page.mouse.move(note.x + 50, note.y + 6);
  await page.mouse.up();
  assert.ok((await row.locator("i").first().boundingBox()).x > note.x);
  await click("Mixer");
  await page.keyboard.press("r");
  await page.waitForSelector(".recording");
  await page.waitForTimeout(740);
  await page.keyboard.press("Enter");
  await page.waitForSelector('.clip strong:text("Take 4")');
  const save = page.waitForEvent("download");
  await page.getByTitle("Save project").click();
  const projectFile = readFileSync(await (await save).path());
  assert.equal(JSON.parse(projectFile).tracks.length, 4);
  await page
    .locator('input[accept=".sonara"]')
    .setInputFiles({
      name: "song.sonara",
      mimeType: "application/json",
      buffer: projectFile,
    });
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".clip").count(), 4);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForSelector(".controls");
  assert.equal(errors.length, 0);
  console.log("Browser smoke tests passed");
} finally {
  await browser.close();
  server.close();
}
