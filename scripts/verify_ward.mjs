import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const base = (process.env.WARD_BASE_URL || "http://127.0.0.1:8194").replace(/\/$/, "");
const out = path.resolve(".impeccable/ward-playtest");
fs.mkdirSync(out, { recursive: true });
const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (fs.existsSync(macChrome) ? macChrome : undefined),
  args: process.platform === "darwin" ? ["--use-angle=metal","--enable-webgl","--ignore-gpu-blocklist"] : [],
});
const errors = [];
function watch(page) {
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error") errors.push(msg.location().url + " " + msg.text()); });
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
}
async function capture(page, file) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished));
    await Promise.allSettled([...document.querySelectorAll(".negative img")].map(img => img.decode()));
  });
  await page.screenshot({path: path.join(out, file + ".png")});
}
async function ready(page) {
  await page.waitForSelector('[data-frame="ready"]', {timeout: 90000});
}
try {
  const p = await browser.newPage({viewport: {width:1440,height:900}});
  watch(p);
  await p.goto(base);
  await ready(p);
  await capture(p,"intake");
  const source = await p.evaluate(async () => {
    const data = await (await fetch("./data/codex.json")).json();
    const ctx = new OfflineAudioContext(1,1,22050);
    for (const recording of data.sounds) {
      const buffer = await (await fetch(recording.file)).arrayBuffer();
      if (!(await ctx.decodeAudioData(buffer)).duration) throw Error(recording.file);
    }
    return data;
  });
  assert.equal(await p.title(), source.title);
  await p.getByRole("button", {name:"Enter the ward"}).click();
  await p.waitForFunction(() => document.pointerLockElement?.tagName === "CANVAS");
  await p.waitForSelector('[data-targeted="true"]');
  await capture(p,"gaze");
  // Mouse look without a button must be able to leave the first target.
  await p.mouse.move(980,500);
  await p.waitForSelector('[data-targeted="false"]');
  await p.keyboard.press("1");
  await p.waitForSelector('[data-targeted="true"]');
  await p.keyboard.press("e");
  await p.getByRole("heading",{name:"Eaka",exact:true}).waitFor();
  await p.waitForFunction(() => !document.pointerLockElement);
  await p.getByText("Previously known as Katak",{exact:true}).waitFor();
  await p.getByRole("button",{name:"Play tape"}).click();
  await p.waitForFunction(() => document.querySelector("audio").currentTime > .04);
  await p.getByRole("button",{name:"Stop tape"}).click();
  await capture(p,"plate");
  const names = new Set();
  for (let n=0; n<50; n++) {
    const index = (14+n)%50, record = source.plates[index];
    const name = (await p.locator(".sheet-entity-name").textContent()).trim();
    const values = [...name.toUpperCase()].map(ch => parseInt(ch,36));
    const total = values.reduce((a,b)=>a+b,0);
    assert.equal(total, 10*record.zones[0]+record.zones[1]);
    assert.equal(1+(values[0]-1)%9,record.zones[0]);
    assert.equal(await p.locator(".former-name").textContent(),"Previously known as "+record.name);
    names.add(name);
    await p.getByRole("button",{name:"Next plate"}).click();
  }
  assert.equal(names.size,50);
  await p.keyboard.press("g");
  assert.equal(await p.locator(".gallery-tile").count(),50);
  await p.getByRole("searchbox").fill("Katak");
  await p.locator(".gallery-tile").filter({hasText:"MESH-14"}).click();
  await p.keyboard.press("/");
  await p.getByRole("textbox",{name:"Summoning phrase"}).fill("Katak");
  await p.keyboard.press("Enter");
  await p.getByRole("heading",{name:"Eaka",exact:true}).waitFor();
  await p.keyboard.press("3");
  await ready(p);
  await capture(p,"corridor");
  await p.keyboard.press("Tab");
  await p.getByRole("button",{name:"Mute audio",exact:true}).click();
  assert.ok(await p.locator("audio").evaluate(el=>el.muted));
  await p.goto(base+"/?modal=mllab");
  await p.getByText("Eight revisions to the Numogram",{exact:true}).click();
  assert.equal(await p.locator('.process-archive a[href*="youtube.com"]').count(),8);
  await p.close();

  const mobile = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  watch(mobile);
  await mobile.goto(base);
  await ready(mobile);
  await mobile.getByText("Swipe on the right",{exact:true}).waitFor();
  await capture(mobile,"intake-mobile");
  await mobile.getByRole("button",{name:"Enter the ward"}).tap();
  await mobile.waitForSelector('[data-targeted="true"]');
  const touch = await mobile.context().newCDPSession(mobile);
  async function slide(x, y, dx, dy, hold = 0) {
    const point = (x, y) => [{x, y, id: 1}];
    await touch.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: point(x,y)});
    await touch.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: point(x+dx,y+dy)});
    if (hold) await mobile.waitForTimeout(hold);
    await touch.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  }
  await slide(260,420,110,5);
  await mobile.waitForSelector('[data-targeted="false"]');
  await mobile.keyboard.press("1");
  await mobile.waitForSelector('[data-targeted="true"]');
  await slide(90,630,75,0,900);
  await mobile.waitForSelector('[data-targeted="false"]');
  await mobile.keyboard.press("1");
  await mobile.waitForSelector('[data-targeted="true"]');
  await mobile.touchscreen.tap(195,422);
  await mobile.getByRole("heading",{name:"Eaka",exact:true}).waitFor();
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await capture(mobile,"plate-mobile");
  await mobile.close();
  const embedded = await browser.newPage();
  watch(embedded);
  await embedded.addInitScript(() => {
    Element.prototype.requestPointerLock = () => Promise.reject(new DOMException("Embedded viewer"));
  });
  await embedded.goto(base);
  await embedded.getByRole("button",{name:"Enter the ward"}).click({timeout:90000});
  await embedded.waitForSelector('[data-targeted="true"]');
  await embedded.mouse.move(840,320);
  await embedded.waitForSelector('[data-targeted="false"]');
  await embedded.keyboard.press("Escape");
  await embedded.getByRole("heading",{name:"Field kit",exact:true}).waitFor();
  await embedded.close();
  assert.deepEqual(errors,[]);
  console.log("Passed desktop entry, pointer lock and mouse look, gaze inspection, audio, all 50 names and addresses, alias lookup, passage change, kit and archive. Passed touch entry and inspection.");
} finally {
  await browser.close();
}
