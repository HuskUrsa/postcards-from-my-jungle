import { chromium } from "playwright-core";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
const base = (process.env.WARD_BASE_URL || "http://127.0.0.1:8194").replace(
  /\/$/,
  "",
);
const out = path.resolve(".impeccable/ward-verification");
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args:
    process.platform === "darwin"
      ? ["--use-angle=metal", "--enable-webgl", "--ignore-gpu-blocklist"]
      : [],
});
const errors = [],
  httpErrors = [];
function watch(page) {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) httpErrors.push([r.status(), r.url()]);
  });
}
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  watch(p);
  await p.goto(base);
  await p.waitForSelector('[data-frame="ready"]');
  const stats = await p.evaluate(async () => {
    const t = [];
    await new Promise((r) => {
      const f = (n) => {
        t.push(n);
        if (t.length === 61) r();
        else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    return Math.round(60000 / (t.at(-1) - t[0]));
  });
  const files = await p.evaluate(async () => {
    const d = await (await fetch("./data/codex.json")).json(),
      ctx = new OfflineAudioContext(1, 1, 22050);
    const durations = await Promise.all(
      d.sounds.map(
        async (s) =>
          (
            await ctx.decodeAudioData(
              await (await fetch("./" + s.file)).arrayBuffer(),
            )
          ).duration,
      ),
    );
    return { title: d.title, durations, figures: d.figures.length };
  });
  assert.equal(await p.title(), files.title);
  await p.keyboard.press("g");
  await p.waitForSelector(".gallery-tile");
  assert.equal(await p.locator(".gallery-tile").count(), 50);
  await p.locator(".gallery-tile").nth(14).click();
  await p.waitForSelector(".sheet-entity-name");
  assert.ok(
    (await p.locator(".sheet-entity-name").innerText()).includes("KATAK"),
  );
  await p.keyboard.press("Space");
  await p.waitForFunction(
    () => document.querySelector("audio").currentTime > 0.04,
  );
  await p.getByRole("button", { name: "Mute audio", exact: true }).click();
  assert.ok(await p.locator("audio").evaluate((a) => a.muted));
  await p.getByRole("tab", { name: "Land 2025 audit" }).click();
  await p.waitForSelector(".audit-fail");
  await p.getByRole("tab", { name: "Theory & Figures" }).click();
  await p
    .getByRole("heading", { name: "Machine Decision & Entropy Lens" })
    .waitFor();
  for (let i = 0; i < 50; i++) {
    await p.locator(".plate-index select").selectOption(String(i));
    assert.ok((await p.locator(".sheet-entity-name").innerText()).length);
  }
  await p.keyboard.press("3");
  await p.keyboard.press("/");
  await p.waitForSelector(".summon-input-row input");
  await p.getByRole("textbox").fill("the Cybernetic Culture Research Unit");
  assert.ok(
    (await p.locator(".cipher-live-strip").innerText()).includes("3193"),
  );
  await p.waitForSelector(".ecg");
  await p.keyboard.press("Escape");
  await p.keyboard.press("/");
  await p.getByRole("textbox").fill("Nick Land");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() =>
    document
      .querySelector(".intercept-badge")
      ?.textContent?.includes("QIANLIYAN"),
  );
  await p.keyboard.press("1");
  await p.keyboard.press("x");
  await p.keyboard.press("x");
  await p.keyboard.press("x");
  await p.waitForSelector(".status-orb.axsys");
  await p.keyboard.press("l");
  await p.waitForSelector(".ml-img");
  assert.equal(await p.locator(".ml-img").count(), 4);
  assert.equal(await p.locator(".guide-item").count(), 8);
  await p.keyboard.press("Escape");
  await p.keyboard.press("?");
  await p
    .getByRole("heading", { name: "Field Guide to the Decimal Labyrinth" })
    .waitFor();

  await p.close();
  const page = await browser.newPage();
  watch(page);
  for (const w of [1440, 390]) {
    const h = w === 1440 ? 900 : 844;
    await page.setViewportSize({ width: w, height: h });
    for (const [name, params] of [
      ["ward", ""],
      ["katak", "?plate=14"],
      ["corridor", "?view=corridor&modal=summon"],
      ["breach", "?view=breach"],
      ["contact", "?modal=gallery"],
      ["lab", "?modal=mllab"],
      ...(w === 1440
        ? [0, 45, 90].map((a) => ["proof-" + a, "?proof=" + a])
        : []),
    ]) {
      await page.goto(base + "/" + params, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-frame="ready"]', { timeout: 90000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(650);
      await page.screenshot({
        path: out + "/" + name + "-" + w + ".png",
        timeout: 60000,
      });
      console.log(name, w, await page.title());
      assert.deepEqual(errors, []);
    }
  }

  assert.deepEqual(errors, []);
  assert.deepEqual(httpErrors, []);
  const result = {
    headlessFramesPerSecond: stats,
    ...files,
    all50Selectable: true,
    audioPlaybackAndMute: true,
    guide: true,
    lab: true,
    errors,
    httpErrors,
  };
  fs.writeFileSync(
    path.join(out, "status.json"),
    JSON.stringify(result, null, 2),
  );
  console.log(result);
} finally {
  await browser.close();
}
