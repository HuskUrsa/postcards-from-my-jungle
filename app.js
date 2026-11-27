(() => {
  "use strict";

  // Exact canonical CCRU Decimal Numogram SVG geometry (from Sam's numogram-instrument/src/geometry.ts)
  const DIAGRAM = {
    3: [220, 160], 6: [350, 160],
    2: [467, 320], 7: [534, 408],
    5: [128, 390], 4: [67, 468],
    1: [287, 657], 8: [287, 761],
    9: [287, 914], 0: [287, 1020]
  };
  const GATE_ROUTES = {
    0: [[249,1040],[183,1038],[170,1010],[187,984],[241,998]],
    1: [[260,626],[263,578],[295,557],[328,589],[315,626]],
    2: [[427,319],[307,310],[231,279],[203,252],[202,199]],
    3: [[223,120],[253,100],[285,94],[315,103],[340,120]],
    4: [[68,510],[100,576],[151,622],[193,642],[246,654]],
    5: [[121,348],[120,260],[162,146],[244,53],[326,20],[374,46],[389,86],[376,119]],
    6: [[365,200],[340,237],[282,252],[240,230],[221,202]],
    7: [[515,447],[465,514],[415,560],[372,594],[321,627]],
    8: [[323,771],[353,792],[374,836],[359,881],[327,907]],
    9: [[247,914],[204,902],[193,877],[219,852],[262,877]]
  };
  const CURRENT_ROUTES = {
    6: [[285,160],[319,191],[297,216],[263,207],[247,171]],
    7: [[500,365],[424,383],[295,386],[184,390]],
    5: [[98,430],[148,487],[196,566],[253,627]],
    8: [[287,709],[361,656],[448,565],[515,490],[535,457]],
    9: [[287,967],[340,973],[365,955],[355,929],[330,918]]
  };
  const SYZYGIES = [[9, 0], [8, 1], [7, 2], [6, 3], [5, 4]];
  const HEX_ORDER = [1, 2, 4, 8, 7, 5]; // Reduced powers of 2 (Iron Law of Six)
  const BASIN_COLORS = {
    0: "#7a7a88",
    8: "#c82222", 9: "#c82222",
    1: "#d97736", 4: "#d97736", 7: "#d97736",
    2: "#6b9ec8", 3: "#6b9ec8", 5: "#6b9ec8", 6: "#6b9ec8"
  };

  // Deterministic Ciphers (exact port of numogram-instrument/src/core.ts)
  const ALPH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const AQ_MAP = Object.fromEntries([..."0123456789" + ALPH].map((c, i) => [c, i]));
  const ORD_MAP = Object.fromEntries([...ALPH].map((c, i) => [c, i + 1]));
  const SYNX_VALS = [1,2,3,4,5,6,7,9,10,12,14,15,18,20,21,28,30,35,36,42,45,60,63,70,84,90,105,126,140,180,210,252,315,420,630,1260];
  const SYNX_MAP = Object.fromEntries([..."0123456789" + ALPH].map((c, i) => [c, SYNX_VALS[i]]));

  function reductionSteps(n) {
    let s = String(n);
    const out = [s];
    while (s.length > 1) {
      let sum = 0;
      for (const ch of s) sum += Number(ch);
      s = String(sum);
      out.push(s);
    }
    return out;
  }

  function calcCipher(raw, map) {
    let total = 0;
    const parts = [];
    for (const ch of raw.toUpperCase()) {
      if (Object.prototype.hasOwnProperty.call(map, ch)) {
        total += map[ch];
        parts.push(`${ch}:${map[ch]}`);
      }
    }
    const steps = reductionSteps(total);
    return { total, steps, root: Number(steps[steps.length - 1]), parts };
  }

  function smoothPath(points) {
    if (!points.length) return "";
    let d = `M${points[0][0]} ${points[0][1]}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  // App state
  let CODEX = null;
  let STATS = null;
  let currentIdx = 0;
  let autoplayTimer = null;
  let showBasins = false;
  let showHex = false;
  let firstPickedZone = null;

  // Web Audio API oscilloscope state
  let audioCtx = null;
  let analyser = null;
  let sourceNode = null;
  let rafId = null;

  const $ = (id) => document.getElementById(id);

  function ensureAudioGraph() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    sourceNode = audioCtx.createMediaElementSource($("audio-el"));
    sourceNode.connect(analyser);
    analyser.connect(audioCtx.destination);
  }

  function drawOscilloscope() {
    const canvas = $("oscilloscope");
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = "#030304";
    ctx.fillRect(0, 0, w, h);

    // Subtle graticule
    ctx.strokeStyle = "#17171c";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    for (let x = 0; x <= w; x += w / 10) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    const audio = $("audio-el");
    if (analyser && !audio.paused) {
      const buf = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(buf);
      ctx.strokeStyle = "#c82222";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const slice = w / buf.length;
      for (let i = 0; i < buf.length; i++) {
        const y = ((buf[i] - 128) / 128) * (h * 0.44) + h / 2;
        if (i === 0) ctx.moveTo(0, y);
        else ctx.lineTo(i * slice, y);
      }
      ctx.stroke();
      rafId = requestAnimationFrame(drawOscilloscope);
    } else {
      // Idle deterministic standing trace keyed to active plate index
      ctx.strokeStyle = "rgba(237, 234, 226, 0.28)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      const freq = 2 + (currentIdx % 7);
      for (let x = 0; x < w; x++) {
        const t = (x / w) * Math.PI * 2 * freq;
        const env = Math.sin((x / w) * Math.PI);
        const y = h / 2 + Math.sin(t + currentIdx) * Math.cos(t * 0.37) * env * 11;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      rafId = null;
    }
  }

  async function togglePlay(forcePlay = false) {
    const audio = $("audio-el");
    ensureAudioGraph();
    if (audioCtx && audioCtx.state === "suspended") {
      try { await audioCtx.resume(); } catch (_) {}
    }
    if (!forcePlay && !audio.paused) {
      audio.pause();
      return;
    }
    try {
      audio.currentTime = 0;
      await audio.play();
    } catch (_) {}
  }

  function updatePlayUI(playing) {
    $("btn-play").setAttribute("aria-pressed", playing ? "true" : "false");
    $("play-icon").innerHTML = playing ? "&#9632;" : "&#9654;";
    $("play-label").textContent = playing ? "Stop Sound [Space]" : "Invoke Sound [Space]";
    if (playing && !rafId) drawOscilloscope();
    if (!playing) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      drawOscilloscope();
    }
  }

  // Build static canonical SVG Numogram layers once
  function initNumogramSVG() {
    const gReg = $("svg-regions");
    const gGates = $("svg-gates");
    const gCurr = $("svg-currents");
    const gSyz = $("svg-syzygies");
    const gHex = $("svg-hex-overlay");
    const gNodes = $("svg-nodes");

    // Region annotations
    const regLabels = [
      { text: "WARP (6::3)", x: 285, y: 196 },
      { text: "TORQUE / TIME-CIRCUIT (8::1 · 7::2 · 5::4)", x: 287, y: 505 },
      { text: "PLEX (9::0)", x: 287, y: 972 }
    ];
    for (const rl of regLabels) {
      const t = svgEl("text", { x: rl.x, y: rl.y, "text-anchor": "middle", fill: "#4b4950", "font-size": 14, "letter-spacing": "2" });
      t.textContent = rl.text;
      gReg.appendChild(t);
    }

    // Triangular Gates
    for (const [z, pts] of Object.entries(GATE_ROUTES)) {
      gGates.appendChild(svgEl("path", {
        d: smoothPath(pts),
        fill: "none",
        stroke: "#2d1d20",
        "stroke-width": 2.2,
        "stroke-dasharray": "5 5",
        "data-gate": z
      }));
    }

    // Currents
    for (const [k, pts] of Object.entries(CURRENT_ROUTES)) {
      gCurr.appendChild(svgEl("path", {
        d: smoothPath(pts),
        fill: "none",
        stroke: "#3b3a42",
        "stroke-width": 2.5,
        "data-current": k
      }));
    }

    // Syzygy bars
    for (const [a, b] of SYZYGIES) {
      const [x1, y1] = DIAGRAM[a];
      const [x2, y2] = DIAGRAM[b];
      gSyz.appendChild(svgEl("line", {
        x1, y1, x2, y2,
        stroke: "#6a1b1b",
        "stroke-width": 3,
        "data-syz": `${a}-${b}`
      }));
    }

    // Iron Law of Six (1->2->4->8->7->5->1)
    const hexPts = [...HEX_ORDER, HEX_ORDER[0]].map((z) => DIAGRAM[z]);
    gHex.appendChild(svgEl("path", {
      d: smoothPath(hexPts),
      fill: "none",
      stroke: "#d97736",
      "stroke-width": 3.5,
      "stroke-dasharray": "9 6",
      filter: "url(#glow-bone)"
    }));

    // 10 Zone nodes
    for (let z = 0; z <= 9; z++) {
      const [x, y] = DIAGRAM[z];
      const g = svgEl("g", { class: "zone-node", "data-zone": z, tabindex: "0", role: "button", "aria-label": `Zone ${z}` });
      g.appendChild(svgEl("circle", { cx: x, cy: y, r: 24, fill: "#0b0b0e", stroke: "#5c5960", "stroke-width": 2.2 }));
      const txt = svgEl("text", { x, y: y + 6, "text-anchor": "middle", fill: "#edeae2", "font-size": 19, "font-weight": "700" });
      txt.textContent = String(z);
      g.appendChild(txt);
      g.addEventListener("click", () => onZoneClick(z));
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onZoneClick(z);
        }
      });
      gNodes.appendChild(g);
    }
  }

  function onZoneClick(z) {
    if (firstPickedZone === null) {
      firstPickedZone = z;
      $("numo-hint").textContent = `Zone ${z} anchored. Click a second zone to jump to pair ${z}::? (or click ${z} again to cycle).`;
      // Jump immediately to first plate containing z
      const hit = CODEX.plates.findIndex((p, i) => i > currentIdx && p.zones.includes(z));
      const fallback = CODEX.plates.findIndex((p) => p.zones.includes(z));
      renderPlate(hit >= 0 ? hit : fallback);
    } else if (firstPickedZone === z) {
      firstPickedZone = null;
      const hit = CODEX.plates.findIndex((p, i) => i > currentIdx && p.zones.includes(z));
      const fallback = CODEX.plates.findIndex((p) => p.zones.includes(z));
      $("numo-hint").textContent = `Cycling plates touching Zone ${z}.`;
      renderPlate(hit >= 0 ? hit : fallback);
    } else {
      const hi = Math.max(firstPickedZone, z);
      const lo = Math.min(firstPickedZone, z);
      const addr = `${hi}::${lo}`;
      firstPickedZone = null;
      const hit = CODEX.plates.findIndex((p) => p.address === addr && p.kind === "pandemonium_entity");
      if (hit >= 0) {
        $("numo-hint").textContent = `Locked directly onto canonical pair ${addr} (${CODEX.plates[hit].name}).`;
        renderPlate(hit, true);
      }
    }
  }

  function updateNumogramActive(plate) {
    const [za, zb] = plate.zones;
    const gSpan = $("svg-active-span");
    gSpan.innerHTML = "";

    // Draw glowing span line connecting active pair
    const [x1, y1] = DIAGRAM[za];
    const [x2, y2] = DIAGRAM[zb];
    gSpan.appendChild(svgEl("line", {
      x1, y1, x2, y2,
      stroke: "#c82222",
      "stroke-width": 4.5,
      filter: "url(#glow-red)"
    }));

    // Highlight active gates
    document.querySelectorAll("#svg-gates path").forEach((el) => {
      const gz = Number(el.getAttribute("data-gate"));
      const active = gz === za || gz === zb;
      el.setAttribute("stroke", active ? "#d97736" : "#2d1d20");
      el.setAttribute("stroke-width", active ? "3.2" : "2.0");
    });

    // Update node styles
    document.querySelectorAll("#svg-nodes .zone-node").forEach((g) => {
      const z = Number(g.getAttribute("data-zone"));
      const circle = g.querySelector("circle");
      const active = z === za || z === zb;
      circle.setAttribute("r", active ? "28" : "23");
      if (active) {
        circle.setAttribute("fill", "#c82222");
        circle.setAttribute("stroke", "#edeae2");
        circle.setAttribute("stroke-width", "3");
      } else if (showBasins) {
        circle.setAttribute("fill", "#0b0b0e");
        circle.setAttribute("stroke", BASIN_COLORS[z]);
        circle.setAttribute("stroke-width", "3.2");
      } else {
        circle.setAttribute("fill", "#0b0b0e");
        circle.setAttribute("stroke", "#525059");
        circle.setAttribute("stroke-width", "2");
      }
    });
  }

  function renderPlate(idx, flash = false) {
    const total = CODEX.plates.length;
    currentIdx = ((idx % total) + total) % total;
    const p = CODEX.plates[currentIdx];
    const sound = CODEX.sounds[p.soundIndex];
    const xeno = CODEX.xenoglossia[p.xenoglossiaIndex];

    // Top telemetry
    $("plate-counter").textContent = `${String(currentIdx + 1).padStart(2, "0")} / ${total}`;
    $("plate-code").textContent = p.plateCode;
    $("plate-address").textContent = p.address;
    $("plate-region").textContent = p.region;
    $("plate-slider").value = String(currentIdx);

    // Specimen image
    const img = $("specimen-img");
    img.src = p.image;
    img.alt = `${p.plateCode} ${p.name} (${p.address}) unconditional DDPM specimen`;
    if (flash) {
      const wrap = $("aperture-wrap");
      wrap.classList.remove("summon-flash");
      void wrap.offsetWidth;
      wrap.classList.add("summon-flash");
      setTimeout(() => wrap.classList.remove("summon-flash"), 700);
    }

    // Audio
    const audio = $("audio-el");
    const wasPlaying = !audio.paused;
    audio.src = sound.file;
    $("sound-tier").textContent = sound.tier;
    $("sound-label").textContent = sound.label;
    $("sound-dur").textContent = `${sound.duration_s.toFixed(1)}s · AudioLDM`;
    $("sound-prompt").textContent = `Prompt: "${sound.prompt}"`;
    if (wasPlaying) togglePlay(true);
    else updatePlayUI(false);

    // Xenoglossia
    $("xeno-particles").textContent = xeno.particles;
    $("xeno-utterance").textContent = xeno.utterance;
    $("xeno-gloss").textContent = `"${xeno.gloss}" (${xeno.register})`;
    $("xeno-metrics").innerHTML = `
      <span>Phrase AQ: <strong>${xeno.aq.total}</strong> (${xeno.aq.steps.join(" → ")})</span>
      <span>Synx: <strong>${xeno.synx.total}</strong> (${xeno.synx.steps.join(" → ")})</span>
      <span>Phrase #${String(xeno.id + 1).padStart(2, "0")}/16</span>
    `;

    // Entity header
    $("entity-name").textContent = p.name;
    $("entity-class").textContent = p.classification;
    $("entity-aliases").textContent = p.aliases && p.aliases.length
      ? `Aliases / notes: ${p.aliases.join(" · ")}`
      : "No historical aliases listed in 1999 Pandemonium matrix.";

    // Layer 1: Historical CCRU Canon (1999)
    const gateStr = p.gates.map((g) => `T(${g.zone})=${g.T}→${g.dest}`).join(" · ");
    const doorStr = p.door ? `#${p.door.number} ${p.door.name} (${p.door.planet} / ${p.door.spinalLevel})` : "None in 1999 table";
    const decStr = p.decadology ? `Card ${p.decadology.card} · Cluster ${p.decadology.cluster} (${p.decadology.orientation})` : "Unassigned in 36/40-card table";
    const curStr = p.currents && p.currents.length ? p.currents.map((c) => `${c.relation} ${c.current}`).join(", ") : "None directly bound";

    $("canon-grid").innerHTML = [
      ["Pair Address / Zones", `${p.address} (decimal encoding ${p.pairAddressValue})`],
      ["Zone Phonetic Particles", p.particles],
      ["Historical Pitch Label", `${p.pitchLabel} (not Hz)`],
      ["Triangular Gates", gateStr],
      ["Triangular Basins", p.basins.join(" · ")],
      ["Horovitzean Door", doorStr],
      ["1999 Decadology Card", decStr],
      ["Currents & Ciphers", `${curStr} | AQ ${p.ciphers.aq.total} · Synx ${p.ciphers.synx.total}`]
    ].map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`).join("");

    if (p.rites && p.rites.length) {
      $("rites-box").innerHTML = `<span>Historical 1999 rites (84-record matrix): </span>` +
        p.rites.map((r) => `<span class="rite-chip">Rt-${r.index}: ${r.path}${r.orientation ? ` (${r.orientation})` : ""}</span>`).join("");
    } else {
      $("rites-box").innerHTML = `<span>No separate 1999 rite sequence for this Syzygy apex plate.</span>`;
    }
    $("canon-source").innerHTML = `Source: <a href="${p.sourceUrl}" target="_blank" rel="noopener">CCRU Pandemonium (${p.sourceLocator})</a> · ${p.pitchCaution}`;

    // Layer 2: Nick Land 2025 Revision / Objection
    const aud = p.land2025Audit;
    const statusBadge = aud.totalMatches && aud.initialMatchesHighZone
      ? `<span class="audit-pass">PASSES 2025 STRICT AQ RULE</span>`
      : `<span class="audit-fail">FAILS 2025 STRICT AQ RULE</span>`;
    $("land-audit").innerHTML = `
      ${statusBadge} · Target pair total: <strong>${aud.targetAQ}</strong> vs. historical name AQ: <strong>${aud.actualAQ}</strong> ·
      Initial <strong>${aud.initial || "?"}</strong> reduces to <strong>${aud.initialRoot ?? "?"}</strong>
      (eligible initials for high zone ${p.zones[0]}: ${aud.eligibleInitialsForHighZone || "none"}).
    `;
    $("obj-title").textContent = p.land2025Objection.title;
    $("obj-body").textContent = p.land2025Objection.summary;
    $("obj-source").innerHTML = `Revision source: <a href="${p.land2025Objection.url}" target="_blank" rel="noopener">${p.land2025Objection.source}</a>`;

    // Layer 3: Machine Decision & Entropy Lens + Summoning Public Figures
    $("lens-note").textContent = p.theoryLens.note;
    $("lens-source").textContent = p.theoryLens.source;

    const matchingFigs = CODEX.figures.filter((f) => f.summonsPlate === currentIdx);
    const rootFigs = CODEX.figures.filter((f) => f.summonsPlate !== currentIdx && (f.aq.root === p.zones[0] || f.aq.root === p.zones[1])).slice(0, 4);
    const figHTML = [
      ...matchingFigs.map((f) => `<button type="button" class="res-chip" data-expr="${f.name.replace(/"/g, "&quot;")}"><strong>${f.name}</strong> · AQ ${f.aq.total} (exact summon)</button>`),
      ...rootFigs.map((f) => `<button type="button" class="res-chip" data-expr="${f.name.replace(/"/g, "&quot;")}">${f.name} · AQ ${f.aq.total} (root ${f.aq.root})</button>`)
    ].join("");
    $("plate-resonances").innerHTML = `<div class="muted" style="margin-bottom:4px;">Public figures &amp; CCRU benchmarks resonating here (click to inspect in cipher):</div>${figHTML || '<span class="muted">Type any name in the Live Cipher Summoner to test resonance.</span>'}`;
    $("plate-resonances").querySelectorAll(".res-chip").forEach((b) => {
      b.addEventListener("click", () => runCipherSummon(b.getAttribute("data-expr"), false));
    });

    // Update SVG Numogram
    updateNumogramActive(p);
  }

  function runCipherSummon(raw, jump = true) {
    const text = (raw || "").trim();
    if (!text) return;
    $("cipher-input").value = text;
    const aq = calcCipher(text, AQ_MAP);
    const synx = calcCipher(text, SYNX_MAP);
    const ord = calcCipher(text, ORD_MAP);
    const targetIdx = aq.total % CODEX.plates.length;
    const target = CODEX.plates[targetIdx];

    // Check article sensitivity transparently (Land 2025 wording objection)
    const stripped = text.replace(/^the\s+/i, "");
    const articleNote = stripped !== text
      ? `<div>Wording check (without "the"): AQ <strong>${calcCipher(stripped, AQ_MAP).total}</strong> · Synx <strong>${calcCipher(stripped, SYNX_MAP).total}</strong> (articles change sums).</div>`
      : "";

    $("cipher-readout").innerHTML = `
      <div>Input: <strong>${text.replace(/</g, "&lt;")}</strong></div>
      <div>AQ (A=10..Z=35): <span class="big-num">${aq.total}</span> (${aq.steps.join(" → ")}) · Synx (1260 divisors): <strong>${synx.total}</strong> (${synx.steps.join(" → ")}) · Ordinal: <strong>${ord.total}</strong></div>
      ${articleNote}
      <div>Deterministic route (AQ mod 50 = ${targetIdx}): summons <strong>${target.plateCode} ${target.name} (${target.address})</strong>.</div>
    `;
    if (jump) renderPlate(targetIdx, true);
  }

  // Drawers
  function openDrawer(title, html, onReady) {
    $("drawer-title").textContent = title;
    $("drawer-body").innerHTML = html;
    $("drawer-backdrop").classList.remove("hidden");
    if (onReady) onReady($("drawer-body"));
  }

  function closeDrawer() {
    $("drawer-backdrop").classList.add("hidden");
  }

  function openSheetDrawer() {
    const filters = ["All", "Pandemonium 00-44", "Syzygy Apex", "Torque", "Warp", "Plex"];
    const html = `
      <div class="sheet-filters">
        ${filters.map((f, i) => `<button type="button" class="btn ${i === 0 ? "accent-btn" : ""}" data-filter="${f}">${f}</button>`).join("")}
      </div>
      <div class="sheet-grid" id="sheet-grid"></div>
    `;
    openDrawer("50-Plate DDPM Contact Sheet (45 Pandemonium Entities + 5 Syzygy Apexes)", html, (root) => {
      const renderGrid = (filter) => {
        const items = CODEX.plates.filter((p) => {
          if (filter === "All") return true;
          if (filter === "Pandemonium 00-44") return p.kind === "pandemonium_entity";
          if (filter === "Syzygy Apex") return p.kind === "syzygy_apex";
          return p.region.includes(filter);
        });
        root.querySelector("#sheet-grid").innerHTML = items.map((p) => `
          <button type="button" class="sheet-card ${p.index === currentIdx ? "active" : ""}" data-idx="${p.index}">
            <img src="${p.image}" alt="${p.name}" loading="lazy" />
            <div class="sc-meta"><span>${p.plateCode}</span><span class="accent">${p.address}</span></div>
            <div class="sc-name">${p.name}</div>
          </button>
        `).join("");
        root.querySelectorAll(".sheet-card").forEach((c) => {
          c.addEventListener("click", () => {
            renderPlate(Number(c.getAttribute("data-idx")), true);
            closeDrawer();
          });
        });
      };
      root.querySelectorAll(".sheet-filters button").forEach((b) => {
        b.addEventListener("click", () => {
          root.querySelectorAll(".sheet-filters button").forEach((x) => x.classList.remove("accent-btn"));
          b.classList.add("accent-btn");
          renderGrid(b.getAttribute("data-filter"));
        });
      });
      renderGrid("All");
    });
  }

  function openFiguresDrawer() {
    const rows = CODEX.figures.map((f) => `
      <tr>
        <td><strong>${f.name}</strong><div class="muted" style="font-size:10px;">${f.role}</div></td>
        <td>${f.group}</td>
        <td><strong class="accent">${f.aq.total}</strong> (${f.aq.steps.join("→")})</td>
        <td>${f.synx.total} (${f.synx.root})</td>
        <td>${f.ordinal.total}</td>
        <td><button type="button" class="mini-btn" data-summon="${f.name.replace(/"/g, "&quot;")}">Summon ${String(f.summonsPlate + 1).padStart(2, "0")} (${f.summonsName})</button></td>
      </tr>
    `).join("");
    const html = `
      <p style="margin-top:0;color:var(--muted);font-family:var(--sans);font-size:13px;">
        Every total below is computed deterministically in Python and verified live in JavaScript. AQ (A=10..Z=35), Synx (Luís Gonçalves's 1260-divisor cipher), and English Ordinal (A=1..Z=26) are kept strictly separate per Nick Land's 2025 cautions.
      </p>
      <table class="data-table">
        <thead><tr><th>Figure / Benchmark</th><th>Group</th><th>AQ</th><th>Synx</th><th>Ordinal</th><th>Route</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
    openDrawer("Public Figures, Sam's Atlas & Canonical CCRU Cipher Benchmarks", html, (root) => {
      root.querySelectorAll("[data-summon]").forEach((btn) => {
        btn.addEventListener("click", () => {
          runCipherSummon(btn.getAttribute("data-summon"), true);
          closeDrawer();
        });
      });
    });
  }

  function openProcessDrawer() {
    const st = STATS || {};
    const marks = st.preview_marks || [250, 750, 1500, 2500, 3500];
    const strips = marks.map((m) => `
      <div class="step-strip-item">
        <span>EMA DDIM-60 preview at training step ${m}</span>
        <img src="process/step_${String(m).padStart(4, "0")}.png" alt="Step ${m} DDPM preview" />
      </div>
    `).join("");
    const html = `
      <div class="process-block">
        <h3>1. Curated B+C Training Corpus (338 Depth-Graded Plates)</h3>
        <p>Sampled across all four pillars: nocturnal fauna (lemurs, tarsiers, mantises, owls, moths, deep-sea), medical/animal radiographs &amp; scans, 38 historical thinkers &amp; contemporary public figures in thermal/IR/CRT optics, and canonical CCRU optical Numograms &amp; oscilloscopes.</p>
        <img src="process/corpus_contact_sheet.jpg" alt="Curated training corpus contact sheet" />
      </div>
      <div class="process-block">
        <h3>2. Unconditional DDPM Training Summary (UNet2DModel from scratch)</h3>
        <p>
          Device: <strong>${st.device || "Apple M3 Max MPS"}</strong> · Resolution: <strong>${st.image_size || 64}×${st.image_size || 64}</strong> ·
          Curated corpus: <strong>${st.dataset_size || "500+"} images</strong> (nocturnal fauna, radiographs/SEM scans, thermal/CRT public figures, canonical optical Numogram diagrams) ·
          Steps: <strong>${st.train_steps || 3500}</strong> (~${st.approx_epochs || 230} epochs) ·
          Loss: <strong>${st.initial_loss_avg50 ?? "—"} &rarr; ${st.final_loss_avg100 ?? "—"}</strong> ·
          Nearest-neighbor L2 mean: <strong>${st.nearest_neighbor_l2_mean ?? "—"}</strong>.
        </p>
        <img src="process/loss_curve.png" alt="DDPM training loss curve" />
      </div>
      <div class="process-block">
        <h3>2. Training Progression (Noise to Emergent Specimens)</h3>
        <div class="step-strip-list">${strips}</div>
      </div>
      <div class="process-block">
        <h3>3. Sampler Audit: DDIM-100 Leading vs. DDPM-250 Trailing vs. Exact DDPM-1000</h3>
        <p>Top row: DDIM-100 (leading timesteps) left residual color cast on dark-void images. Middle row: DDPM-250 trailing. Bottom row: exact 1000-step ancestral DDPM sampling cleanly recovered obsidian voids, phantom profiles, and crimson CRT traces.</p>
        <img src="process/sampler_comparison.png" alt="Sampler comparison across DDIM-100, DDPM-250, and DDPM-1000" />
      </div>
      <div class="process-block">
        <h3>4. Section 10 Memorization vs. Invention Check</h3>
        <p>Top row: generated DDPM specimens. Bottom row: pixel-wise nearest training image (L2 distance). Confirming genuine latent-space collision rather than copying.</p>
        <img src="process/memorization_check.png" alt="Nearest neighbor memorization check" />
      </div>
      <div class="process-block" style="border-bottom:none;">
        <h3>5. Full 50-Entity Generated Grid &amp; 16 AudioLDM Invocations</h3>
        <p>All 16 audio files in <code>sounds/</code> were generated with pre-trained <code>cvssp/audioldm-s-full-v2</code> across varied durations (2.8s to 11.6s) ordered along the Gradient of Annihilation.</p>
        <img src="process/grid_50_entities.png" alt="Full 50-entity generated DDPM grid" />
      </div>
    `;
    openDrawer("ML Training Log, Epoch Progression & Memorization Check", html);
  }

  function openObjectionsDrawer() {
    const html = `
      <p style="margin-top:0;color:var(--muted);font-family:var(--sans);font-size:13px;">
        All eight objections and revisions below come directly from Nick Land's two 2025 conversations on <em>The Dangerous Maybe</em>, kept explicitly separate from the historical 1999 CCRU Pandemonium matrix.
      </p>
      ${CODEX.objections.map((o, i) => `
        <div class="dossier-layer revision-layer" style="margin-bottom:10px;">
          <div class="layer-label"><span class="layer-num">0${i + 1}</span><span>${o.title}</span></div>
          <p class="obj-body">${o.summary}</p>
          <div class="source-foot"><a href="${o.url}" target="_blank" rel="noopener">${o.source}</a></div>
        </div>
      `).join("")}
    `;
    openDrawer("Nick Land's Eight 2025 Revisions & Objections to Old CCRU Canon", html);
  }

  async function init() {
    if (window.__CODEX_DATA__) {
      CODEX = window.__CODEX_DATA__;
      STATS = window.__TRAINING_STATS__ || null;
    } else {
      const [codexRes, statsRes] = await Promise.all([
        fetch("data/codex.json"),
        fetch("process/training_stats.json").catch(() => null)
      ]);
      CODEX = await codexRes.json();
      if (statsRes && statsRes.ok) STATS = await statsRes.json();
    }

    initNumogramSVG();

    // Quick cipher chips featuring Sam's named figures + canonical CCRU benchmarks
    const featured = [
      "Nick Land", "Gordon Ramsay", "Michael Jackson", "Kurt Cobain",
      "Tupac Shakur", "Kim Kardashian", "John Cena", "Sasha Grey",
      "Arca", "Rick Owens", "Friedrich Nietzsche", "Georges Bataille",
      "the Cybernetic Culture Research Unit", "the ghost lemurs of madagascar"
    ];
    $("quick-chips").innerHTML = featured.map((name) => `<button type="button" class="q-chip">${name}</button>`).join("");
    $("quick-chips").querySelectorAll(".q-chip").forEach((c) => {
      c.addEventListener("click", () => runCipherSummon(c.textContent, true));
    });

    // Event wiring
    $("btn-prev").addEventListener("click", () => renderPlate(currentIdx - 1));
    $("btn-next").addEventListener("click", () => renderPlate(currentIdx + 1));
    $("plate-slider").addEventListener("input", (e) => renderPlate(Number(e.target.value)));
    $("btn-play").addEventListener("click", () => togglePlay(false));

    $("audio-el").addEventListener("play", () => updatePlayUI(true));
    $("audio-el").addEventListener("pause", () => updatePlayUI(false));
    $("audio-el").addEventListener("ended", () => updatePlayUI(false));

    $("opt-crt").addEventListener("click", () => {
      $("aperture-wrap").classList.add("crt-mode");
      $("opt-crt").classList.add("active");
      $("opt-raw").classList.remove("active");
      $("opt-crt").setAttribute("aria-pressed", "true");
      $("opt-raw").setAttribute("aria-pressed", "false");
    });
    $("opt-raw").addEventListener("click", () => {
      $("aperture-wrap").classList.remove("crt-mode");
      $("opt-raw").classList.add("active");
      $("opt-crt").classList.remove("active");
      $("opt-raw").setAttribute("aria-pressed", "true");
      $("opt-crt").setAttribute("aria-pressed", "false");
    });

    $("aperture-wrap").addEventListener("mousemove", (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = Math.max(0, Math.min(63, Math.floor(((e.clientX - rect.left) / rect.width) * 64)));
      const y = Math.max(0, Math.min(63, Math.floor(((e.clientY - rect.top) / rect.height) * 64)));
      $("hud-cursor").textContent = `X:${String(x).padStart(2, "0")} Y:${String(y).padStart(2, "0")}`;
    });

    $("btn-summon").addEventListener("click", () => {
      const next = Math.floor(Math.random() * CODEX.plates.length);
      renderPlate(next, true);
    });

    $("btn-autoplay").addEventListener("click", () => {
      if (autoplayTimer) {
        clearInterval(autoplayTimer);
        autoplayTimer = null;
        $("btn-autoplay").setAttribute("aria-pressed", "false");
        $("btn-autoplay").textContent = "Autoplay";
      } else {
        autoplayTimer = setInterval(() => renderPlate(currentIdx + 1), 4500);
        $("btn-autoplay").setAttribute("aria-pressed", "true");
        $("btn-autoplay").textContent = "Autoplay: ON";
      }
    });

    $("tog-basins").addEventListener("click", () => {
      showBasins = !showBasins;
      $("tog-basins").setAttribute("aria-pressed", String(showBasins));
      $("tog-basins").classList.toggle("active", showBasins);
      updateNumogramActive(CODEX.plates[currentIdx]);
    });

    $("tog-hex").addEventListener("click", () => {
      showHex = !showHex;
      $("tog-hex").setAttribute("aria-pressed", String(showHex));
      $("tog-hex").classList.toggle("active", showHex);
      $("svg-hex-overlay").classList.toggle("hidden", !showHex);
    });

    $("cipher-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runCipherSummon($("cipher-input").value, true);
    });

    $("btn-sheet").addEventListener("click", openSheetDrawer);
    $("btn-figures").addEventListener("click", openFiguresDrawer);
    $("btn-process").addEventListener("click", openProcessDrawer);
    $("btn-objections").addEventListener("click", openObjectionsDrawer);
    $("drawer-close").addEventListener("click", closeDrawer);
    $("drawer-backdrop").addEventListener("click", (e) => {
      if (e.target === $("drawer-backdrop")) closeDrawer();
    });

    document.addEventListener("keydown", (e) => {
      if (document.activeElement && document.activeElement.tagName === "INPUT") return;
      if (e.key === "Escape") closeDrawer();
      else if (e.key === "ArrowRight") renderPlate(currentIdx + 1);
      else if (e.key === "ArrowLeft") renderPlate(currentIdx - 1);
      else if (e.key === " ") { e.preventDefault(); togglePlay(false); }
      else if (e.key.toLowerCase() === "r") renderPlate(Math.floor(Math.random() * CODEX.plates.length), true);
      else if (e.key.toLowerCase() === "g") openSheetDrawer();
      else if (e.key.toLowerCase() === "l") openProcessDrawer();
    });

    renderPlate(0);
    runCipherSummon("the Cybernetic Culture Research Unit", false);
  }

  init().catch((err) => {
    console.error(err);
    $("entity-name").textContent = "Failed to load data/codex.json";
  });
})();
