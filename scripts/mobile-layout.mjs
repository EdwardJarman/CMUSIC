import { chromium as browserType } from "playwright";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const server = createServer((_, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end(readFileSync("dist/index.html"));
}).listen(5150);

const browser = await browserType.launch({ args: ["--no-sandbox"] });

const viewports = [
  { name: "iphone15-852x393", width: 852, height: 393 },
  { name: "iphone15promax-932x430", width: 932, height: 430 },
  { name: "androidcompact-800x360", width: 800, height: 360 },
  { name: "iphoneSE-667x375", width: 667, height: 375 },
];

const failures = [];
const check = (cond, msg) => {
  if (!cond) failures.push(msg);
};

try {
  for (const vp of viewports) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      isMobile: true,
      hasTouch: true,
    });
    await page.goto("http://localhost:5150");
    await page.waitForSelector(".clip");

    // ── Studio layout ──
    const studio = await page.evaluate(() => {
      const r = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height };
      };
      const lane = document.querySelector(".lane:not(.ruler)");
      const laneB = lane.getBoundingClientRect();
      return {
        top: r(".top"),
        transport: r(".transport"),
        footer: r("footer"),
        arrangeBar: r(".arrangebar"),
        laneH: laneB.height,
        lanes: document.querySelectorAll(".lane:not(.ruler)").length,
        work: r(".work"),
        editors: r(".editors"),
      };
    });
    check(studio.top && studio.top.height <= 38, `${vp.name} top bar ≤38px`);
    check(studio.transport && studio.transport.height <= 44, `${vp.name} transport ≤44px`);
    check(studio.footer && studio.footer.height <= 26, `${vp.name} footer ≤26px`);
    check(studio.arrangeBar && studio.arrangeBar.height <= 34, `${vp.name} arrange bar ≤34px`);
    check(studio.laneH >= 20, `${vp.name} lane height ≥20px (got ${studio.laneH})`);
    check(studio.lanes >= 8, `${vp.name} ≥8 lanes visible`);
    check(studio.work && studio.work.height >= 180, `${vp.name} arrangement work area ≥180px`);
    check(studio.editors && studio.editors.height <= 220, `${vp.name} mixer dock ≤220px (got ${studio.editors && studio.editors.height})`);

    // ── Wave 3 · touch targets (landscape) ──
    // Top bar: buttons are 44px targets on a 38px bar (bar cap gate), so assert
    // ≥38px per the touch seam's measured selectors. Transport buttons 44×44.
    const touch = await page.evaluate(() => {
      const visible = (els) => els.filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      const h = (sel) => {
        const els = visible([...document.querySelectorAll(sel)]);
        if (!els.length) return null;
        return Math.min(...els.map((e) => e.getBoundingClientRect().height));
      };
      const w = (sel) => {
        const els = visible([...document.querySelectorAll(sel)]);
        if (!els.length) return null;
        return Math.min(...els.map((e) => e.getBoundingClientRect().width));
      };
      return {
        // .landscape-touch-top: header row (38px bar, 44px button targets)
        topBtnH: h(".landscape-touch-top button, .landscape-touch-top nav button, .landscape-touch-top .right button, .landscape-touch-top .view-switch button"),
        // .landscape-touch-transport: transport row (44px bar, 44×44 buttons)
        transportBtnH: h(".landscape-touch-transport button"),
        transportBtnW: w(".landscape-touch-transport .controls button"),
        // .landscape-touch-arrange .clip: expanded clip hit area for drag/select
        clipH: h(".landscape-touch-arrange .clip"),
        // top bar must not overflow horizontally (T2)
        topScrollW: (() => {
          const el = document.querySelector(".landscape-touch-top");
          return el ? { scrollW: el.scrollWidth, clientW: el.clientWidth } : null;
        })(),
      };
    });
    check(touch.topBtnH !== null && touch.topBtnH >= 38, `${vp.name} top-bar button height ≥38px (got ${touch.topBtnH})`);
    check(touch.transportBtnH !== null && touch.transportBtnH >= 44, `${vp.name} transport button height ≥44px (got ${touch.transportBtnH})`);
    check(touch.transportBtnW !== null && touch.transportBtnW >= 44, `${vp.name} transport control width ≥44px (got ${touch.transportBtnW})`);
    check(touch.clipH !== null && touch.clipH >= 44, `${vp.name} clip drag/select hit area ≥44px (got ${touch.clipH})`);
    check(touch.topScrollW && touch.topScrollW.scrollW <= touch.topScrollW.clientW, `${vp.name} top bar no horizontal overflow (scrollW ${touch.topScrollW && touch.topScrollW.scrollW} vs clientW ${touch.topScrollW && touch.topScrollW.clientW})`);

    // ── Wave 3 · Mixer fader rails + strip overlap ──
    // Fader rail: .landscape-mixer .rail (horizontal rail, 40px tall).
    // Master strip: .landscape-mixer .master must not intersect other strips.
    await page.locator(".tabs button", { hasText: "Mixer" }).first().click();
    await page.waitForSelector(".landscape-mixer");
    const mixer = await page.evaluate(() => {
      const rail = document.querySelector(".landscape-mixer .rail");
      const railH = rail ? rail.getBoundingClientRect().height : null;
      const strips = [...document.querySelectorAll(".landscape-mixer .strip")];
      const master = strips.find((s) => s.classList.contains("master"));
      let overlap = false;
      if (master) {
        const mb = master.getBoundingClientRect();
        for (const s of strips) {
          if (s === master) continue;
          const b = s.getBoundingClientRect();
          const intersects = !(b.right <= mb.left || b.left >= mb.right || b.bottom <= mb.top || b.top >= mb.bottom);
          if (intersects) {
            overlap = true;
            break;
          }
        }
      }
      return { railH, stripCount: strips.length, masterOverlap: overlap };
    });
    check(mixer.railH !== null && mixer.railH >= 40, `${vp.name} mixer fader rail height ≥40px (got ${mixer.railH})`);
    check(mixer.stripCount >= 2, `${vp.name} mixer strips present (got ${mixer.stripCount})`);
    check(!mixer.masterOverlap, `${vp.name} mixer Master strip does not overlap other strips`);

    // Browser drawer + touch-sized rows
    await page.locator('button[title="Browser (F2)"]').first().click();
    await page.waitForSelector("aside");
    const aside = await page.evaluate(() => {
      const b = document.querySelector("aside").getBoundingClientRect();
      const rowH = (sel) => {
        const els = [...document.querySelectorAll(sel)];
        if (!els.length) return null;
        return Math.min(...els.map((e) => e.getBoundingClientRect().height));
      };
      return {
        left: b.left,
        right: b.right,
        width: b.width,
        top: b.top,
        bottom: b.bottom,
        // .landscape-touch-browser .tree .file / .folder: 44px rows
        fileH: rowH(".landscape-touch-browser .tree .file"),
        folderH: rowH(".landscape-touch-browser .tree .folder"),
      };
    });
    check(aside.left === 0, `${vp.name} drawer flush-left`);
    check(aside.width <= vp.width * 0.86, `${vp.name} drawer width ≤86vw (got ${aside.width})`);
    check(aside.top >= 30 && aside.bottom <= vp.height, `${vp.name} drawer within viewport vertically`);
    check(aside.fileH !== null && aside.fileH >= 44, `${vp.name} browser file row height ≥44px (got ${aside.fileH})`);
    check(aside.folderH !== null && aside.folderH >= 44, `${vp.name} browser folder row height ≥44px (got ${aside.folderH})`);
    await page.locator(".mobile-browser-backdrop").click({ position: { x: vp.width - 20, y: 200 } });
    await page.waitForSelector("aside", { state: "detached" });

    // ── Wave 3 · Channel-rack step buttons ──
    // .landscape-touch-work .rack .steps > button[data-step]: 44px step targets.
    await page.locator(".tabs button", { hasText: "Channel Rack" }).first().click();
    await page.waitForSelector(".landscape-touch-work .rack");
    const rack = await page.evaluate(() => {
      const els = [...document.querySelectorAll(".landscape-touch-work .rack .steps > button[data-step]")];
      if (!els.length) return { stepH: null, stepCount: 0 };
      return {
        stepH: Math.min(...els.map((e) => e.getBoundingClientRect().height)),
        stepCount: els.length,
      };
    });
    check(rack.stepCount >= 8, `${vp.name} rack step buttons present (got ${rack.stepCount})`);
    check(rack.stepH !== null && rack.stepH >= 44, `${vp.name} rack step button height ≥44px (got ${rack.stepH})`);

    // ── Synth & Beats ──
    await page.getByText("Synth & Beats", { exact: true }).first().click();
    await page.waitForSelector(".sonora-subbar");
    await page.waitForTimeout(350);
    const son = await page.evaluate(() => {
      const subbarEl = document.querySelector(".sonora-subbar");
      if (!subbarEl) return null;
      const subbar = subbarEl.getBoundingClientRect();
      const sidebar = document.querySelector(".sonora-sidebar");
      const sb = sidebar.getBoundingClientRect();
      const mixer = document.querySelector(".sonora-mixer");
      const m = mixer.getBoundingClientRect();
      return {
        subbarH: subbar.height,
        sidebarW: sb.width,
        sidebarDisplay: getComputedStyle(sidebar).display,
        mixerH: m.height,
        stage: document.querySelector(".sonora-stage").getBoundingClientRect().height,
      };
    });
    check(son && son.subbarH <= 38, `${vp.name} sonora subbar ≤38px`);
    check(son && son.sidebarDisplay === "none", `${vp.name} sonora sidebar hidden when collapsed`);
    check(son && son.mixerH <= 90, `${vp.name} mixer dock collapsed ≤90px (got ${son && son.mixerH})`);
    check(son && son.stage >= 180, `${vp.name} sonora stage ≥180px`);

    // Sample drawer overlay
    await page.getByText("Samples", { exact: true }).first().click();
    await page.waitForTimeout(250);
    const sd = await page.evaluate(() => {
      const b = document.querySelector(".sonora-sidebar").getBoundingClientRect();
      return { w: b.width, l: b.left, d: getComputedStyle(document.querySelector(".sonora-sidebar")).display, z: getComputedStyle(document.querySelector(".sonora-sidebar")).zIndex };
    });
    check(sd.d !== "none" && sd.l === 0 && sd.w <= vp.width * 0.86, `${vp.name} sonora drawer opens as overlay`);
    await page.getByText("Samples", { exact: true }).first().click();
    await page.waitForTimeout(200);

    // Beat Maker pads
    await page.getByRole("tab", { name: "Beat Maker" }).click();
    await page.waitForSelector(".sonora-pad");
    const pads = await page.evaluate(() => {
      const el = document.querySelector(".sonora-pad");
      const b = el.getBoundingClientRect();
      return { count: document.querySelectorAll(".sonora-pad").length, h: b.height };
    });
    check(pads.count >= 8, `${vp.name} ≥8 pads`);
    check(pads.h >= 44, `${vp.name} pad height ≥44px (got ${pads.h})`);

    // Keyboard expand
    await page.getByRole("tab", { name: "Synth", exact: true }).click();
    await page.waitForTimeout(250);
    if ((await page.locator(".sonora-keybed").count()) === 0) {
      await page
        .locator('.sonora-root button', { hasText: "KEYBOARD" })
        .first()
        .click();
      await page.waitForTimeout(250);
    }
    const keybed = await page.evaluate(() => {
      const el = document.querySelector(".sonora-keybed");
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { h: b.height, keys: document.querySelectorAll(".sonora-key").length };
    });
    check(keybed && keybed.keys >= 20, `${vp.name} keybed has keys (got ${keybed && keybed.keys})`);
    check(keybed && keybed.h <= 110, `${vp.name} keybed compact ≤110px (got ${keybed && keybed.h})`);

    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}

if (failures.length) {
  console.log("FAILURES:");
  for (const f of failures) console.log(" -", f);
  process.exit(1);
}
console.log("ALL MOBILE LAYOUT CHECKS PASSED");
