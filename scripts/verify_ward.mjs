import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const base = (process.env.WARD_BASE_URL || "http://127.0.0.1:8194").replace(/\/$/, "");
const out = path.resolve(".impeccable/ward-v5-playtest");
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
  await p.getByRole("button",{name:"Examine exposure"}).click();
  const originalFiles = new Set(), utterances = new Set(), calls = new Set();
  for (let n = 0; n < 50; n++) {
    const record = source.plates[(14 + n) % 50];
    const original = p.locator(".negative img");
    await original.evaluate(img => img.decode());
    assert.equal(await original.getAttribute("src"), "./" + record.image);
    originalFiles.add(record.image);
    const utterance = await p.locator(".exposure-voice [lang=und]").innerText();
    assert.equal(utterance, source.xenoglossia[record.xenoglossiaIndex].utterance);
    utterances.add(utterance);
    const call = source.sounds[record.soundIndex].file;
    if (!calls.has(call)) {
      await p.getByRole("button",{name:"Play tape",exact:true}).click();
      await p.waitForFunction(file => {
        const el = document.querySelector("audio");
        return el.getAttribute("data-src") === "./" + file && el.currentTime > .02;
      }, call, {polling:100}).catch(async err => {
        throw Error("Tape " + call + " at exposure " + n + ": " + await p.locator("audio").evaluate(el =>
          [el.getAttribute("data-src"), el.currentSrc, el.currentTime, el.error?.message, el.paused].join(" / ")), {cause:err});
      });
      const stop = p.getByRole("button",{name:"Stop tape",exact:true});
      if (await stop.isVisible()) await stop.click();
      calls.add(call);
    }
    if (n === 0) await capture(p, "negative");
    await p.getByRole("button",{name:"Next exposure"}).click();
  }
  assert.equal(originalFiles.size,50);
  assert.equal(calls.size,16);
  assert.equal(utterances.size,16);
  await p.getByRole("button",{name:"Lower exposure"}).click();
  await p.getByRole("button",{name:"Floor diagram"}).click();
  assert.equal(await p.getByRole("button",{name:/^Zone [0-9], unvisited$/}).count(),10);
  await p.getByRole("button",{name:"Current",exact:true}).click();
  assert.ok(await p.getByRole("button",{name:"Trace Sink on the floor"}).isDisabled());
  await capture(p,"diagram");
  await p.getByRole("button",{name:"Fold the diagram"}).click();
  await p.getByRole("button",{name:"Source record"}).click();
  await p.getByRole("button",{name:"Reading room",exact:true}).click();
  assert.equal(await p.getByRole("combobox").locator("option").count(),8);
  await p.getByRole("button",{name:/Open the process archive/}).click();
  await p.getByText("Eight revisions to the Numogram",{exact:true}).click();
  const layers = p.locator(".process-archive details").filter({has:p.getByText("Eight revisions to the Numogram",{exact:true})});
  assert.equal(await layers.locator("section").count(),8);
  assert.ok((await layers.locator('a[href*="youtube.com"][href*="&t="]').count())>=8);
  await p.getByText("Corpus size, resolution and training length",{exact:true}).click();
  assert.equal(await p.locator(".process-archive tbody tr").count(),4);
  await p.getByText("Figure index",{exact:true}).click();
  assert.equal(await p.locator(".process-archive details").filter({has:p.getByText("Figure index",{exact:true})}).locator("li").count(),54);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Escape");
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
  assert.ok(await p.evaluate(() => {
    const message = document.querySelector(".intercept-toast");
    if (!message) return true;
    const a = message.getBoundingClientRect();
    return [...document.querySelectorAll(".lamp-hints,.field-counter,.kit-trigger")].every(node => {
      const b = node.getBoundingClientRect();
      return a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left;
    });
  }), "A field transmission must clear the lamp instructions, counter and kit");
  await p.keyboard.press("Tab");
  await p.getByRole("button",{name:"Mute audio",exact:true}).click();
  assert.ok(await p.locator("audio").evaluate(el=>el.muted));
  await p.close();

  const mobile = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1});
  watch(mobile);
  await mobile.goto(base);
  await ready(mobile);
  await capture(mobile,"intake-mobile");
  await mobile.getByRole("button",{name:"Enter the ward"}).tap();
  await mobile.getByText("Swipe on the right",{exact:true}).filter({visible:true}).first().waitFor();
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
  const fallback = await browser.newPage({
    viewport:{width:375,height:812}, hasTouch:true, isMobile:true, reducedMotion:"reduce",
  });
  fallback.on("pageerror", err => errors.push(err.message));
  await fallback.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.includes("webgl") ? null : getContext.call(this, type, ...args);
    };
  });
  await fallback.goto(base);
  const byName = name => fallback.getByRole("button",{name,exact:true});
  await byName("Open the register").click();
  const search = fallback.getByRole("searchbox");
  assert.equal(await fallback.locator(".gallery-tile").count(),50);
  await search.fill("Katak");
  await byName("View exposures").click();
  await fallback.getByRole("heading",{name:"Eaka",exact:true}).waitFor();
  await byName("Next exposure").click();
  await byName("Previous exposure").click();
  await byName("Play tape").click();
  await fallback.waitForFunction(() => document.querySelector("audio").currentTime > .08);
  await byName("Stop tape").click();
  await byName("Read the exposure notes").click();
  await fallback.getByRole("heading",{name:/The Moon/}).waitFor();
  assert.equal(await fallback.evaluate(() => document.documentElement.scrollWidth),375);
  await byName("Close source record").click();
  await byName("Lower exposure").click();
  assert.equal(await search.inputValue(),"Katak");
  await fallback.close();
  assert.deepEqual(errors,[]);
  console.log("Passed pointer-lock, fallback mouse look and touch entry. Verified 50 plates, 16 tapes, 16 utterances, original-photo slideshow, 50 inscriptions, alias lookup, diagram lock, eight timestamped revisions, eight reading slips, 54 figures, four training runs and the no-WebGL, reduced-motion register.");
} finally {
  await browser.close();
}
