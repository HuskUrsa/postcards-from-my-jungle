import { TapeTrace } from "./audio/TapeTrace.jsx";
import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Play,
  Square,
  Sparkles,
  Search,
  Compass,
  Grid,
  FlaskConical,
  HelpCircle,
  X,
  Zap,
  Layers,
  Eye,
  ArrowUpRight,
} from "lucide-react";
import { LabyrinthEngine } from "./world/LabyrinthEngine.js";
import { SoundEngine } from "./audio/SoundEngine.js";
import {
  AQ_MAP,
  SYNX_MAP,
  ORD_MAP,
  calcCipher,
  plainEnglishSummary,
  detectEasterEgg,
  CORRUPTED_TICKER,
  PLAIN_GLOSSARY,
} from "./data/ciphers.js";

const SPRING_DRAWER = { type: "spring", duration: 0.45, bounce: 0.12 };
const SPRING_POP = { type: "spring", duration: 0.34, bounce: 0.16 };

const FEATURED_FIGURES = [
  "Nick Land",
  "Gordon Ramsay",
  "Michael Jackson",
  "Kurt Cobain",
  "Tupac Shakur",
  "Kim Kardashian",
  "John Cena",
  "Sasha Grey",
  "Arca",
  "Rick Owens",
  "Friedrich Nietzsche",
  "Georges Bataille",
  "the Cybernetic Culture Research Unit",
  "the ghost lemurs of madagascar",
  "axsys",
];

export default function App() {
  const [codex, setCodex] = useState(() => window.__CODEX_DATA__ || null);
  const [stats, setStats] = useState(() => window.__TRAINING_STATS__ || null);
  const [activeIdx, setActiveIdx] = useState(14);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("canon");
  const [modal, setModal] = useState(null); // "summon" | "gallery" | "mllab" | "guide" | null
  const [galleryFilter, setGalleryFilter] = useState("All");
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showBasins, setShowBasins] = useState(false);
  const [showHex, setShowHex] = useState(false);
  const [axsysMode, setAxsysMode] = useState(false);
  const [tickerIdx, setTickerIdx] = useState(0);
  const [encounteredCount, setEncounteredCount] = useState(0);
  const visitedZones = useRef(new Set());
  const katakUnlocked = useRef(false);
  const [toast, setToast] = useState(null);

  // Summoner state
  const [query, setQuery] = useState("the Cybernetic Culture Research Unit");

  const canvasHostRef = useRef(null);
  const audioElRef = useRef(null);
  const [wardReady, setWardReady] = useState(false);
  const [wardError, setWardError] = useState("");
  const engineRef = useRef(null);
  const soundRef = useRef(null);
  const xPressRef = useRef([]);
  const toastTimerRef = useRef(null);

  // Load codex if bundle wasn't inlined
  useEffect(() => {
    if (!codex) {
      fetch("./data/codex.json")
        .then((r) => r.json())
        .then(setCodex)
        .catch(console.error);
    }
    if (!stats) {
      fetch("./process/training_stats.json")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setStats(d))
        .catch(() => {});
    }
  }, [codex, stats]);

  const showToast = useCallback((badge, line, duration = 4800) => {
    setToast({ badge, line });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), duration);
  }, []);

  const checkKatak = useCallback(
    (nextZones) => {
      if (!katakUnlocked.current && nextZones.has(5) && nextZones.has(4)) {
        katakUnlocked.current = true;
        engineRef.current?.unlockKatak();
        soundRef.current?.playSummon("default");
        showToast(
          "KATAK CONVERGENCE UNLOCKED (5::4 → 1)",
          "Both poles visited. The sink and gate T(4)=10 glow at Zone 1.",
          6200,
        );
      }
    },
    [showToast],
  );

  const selectDemon = useCallback(
    (idx, { glide = true, autoPlay = false, openSheet = true } = {}) => {
      if (!codex) return;
      const total = codex.plates.length;
      const target = ((idx % total) + total) % total;
      setActiveIdx(target);
      if (openSheet) setSheetOpen(true);

      const plate = codex.plates[target];
      engineRef.current?.focusDemon(target, { glide });
      if (engineRef.current) {
        setEncounteredCount(engineRef.current.encountered.size);
      }
      for (const z of plate.zones) visitedZones.current.add(z);
      checkKatak(visitedZones.current);

      if (autoPlay) {
        const sound = codex.sounds[plate.soundIndex];
        soundRef.current?.playClip(`./${sound.file}`);
      } else if (soundRef.current?.isPlaying) {
        const sound = codex.sounds[plate.soundIndex];
        soundRef.current.playClip(`./${sound.file}`);
      }
    },
    [codex, checkKatak],
  );

  // Initialize SoundEngine & Three.js LabyrinthEngine
  useEffect(() => {
    if (!codex || !canvasHostRef.current) return;
    const se = new SoundEngine();
    se.onPlayStateChange = (flag) => setPlaying(flag);
    if (audioElRef.current) se.attachAudioElement(audioElRef.current);
    soundRef.current = se;

    const eng = new LabyrinthEngine(canvasHostRef.current, codex, se, {
      onSelectDemon: (idx) => {
        selectDemon(idx, { glide: true, openSheet: true });
      },
    });
    engineRef.current = eng;
    eng.ready
      .then(() => {
        if (!eng.closed) setWardReady(true);
      })
      .catch((e) => {
        if (!eng.closed) setWardError(e.message);
      });

    // Optional deep-link URL params (?enter=1, ?plate=14, ?axsys=1, ?modal=summon|gallery|mllab)
    const params = new URLSearchParams(window.location.search);
    if (
      params.get("enter") === "1" ||
      params.has("plate") ||
      params.has("axsys")
    ) {
      const n = Number(params.get("plate") ?? 14);
      const pIdx = Number.isInteger(n)
        ? Math.max(0, Math.min(codex.plates.length - 1, n))
        : 14;

      setActiveIdx(pIdx);
      setSheetOpen(params.has("plate"));

      if (params.has("plate")) {
        eng.focusDemon(pIdx, { snap: true });
        setEncounteredCount(eng.encountered.size);
        for (const z of codex.plates[pIdx].zones) visitedZones.current.add(z);
        if (visitedZones.current.has(5) && visitedZones.current.has(4)) {
          katakUnlocked.current = true;
          eng.unlockKatak();
        }
      }
      if (params.get("axsys") === "1") {
        setAxsysMode(true);
        eng.setAxsys(true);
      }
      const m = params.get("modal");
      if (m && ["summon", "gallery", "mllab", "guide"].includes(m)) setModal(m);
    }

    const preset = params.get("view");
    if (["overview", "breach", "corridor"].includes(preset)) {
      eng.setView(preset);
      setActiveIdx(eng.active);
      setSheetOpen(false);
    }
    if (["0", "45", "90"].includes(params.get("proof"))) {
      const i = 14,
        o = eng.orbs[i];
      eng.active = i;
      eng.rig.focus(
        o.position,
        o.scale.x,
        (Number(params.get("proof")) * Math.PI) / 180,
        true,
      );
      eng.optics.film.material.uniforms.halation.value = 0;
      eng.rig.reading = true;
    }
    if (
      params.get("modal") &&
      ["gallery", "mllab", "summon", "guide"].includes(params.get("modal"))
    )
      setModal(params.get("modal"));
    return () => {
      se.stopClip();
      se.ctx?.close();
      eng.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codex]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.rig.locked = Boolean(modal);
      engineRef.current.rig.reading =
        sheetOpen || new URLSearchParams(location.search).has("proof");
      engineRef.current.rig.keys.clear();
    }
  }, [modal, sheetOpen, codex]);
  const changeView = (name) => {
    engineRef.current?.setView(name);
    setActiveIdx(name === "corridor" ? 4 : 14);
    setSheetOpen(false);
    setModal(null);
  };

  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement;
    const overlay = Array.from(document.querySelectorAll(".modal-scrim")).find(
      (el) =>
        el.querySelector(
          '[aria-label="' +
            {
              mllab: "ML Lab",
              guide: "Field guide",
              gallery: "Contact sheet",
              summon: "Summoner",
            }[modal] +
            '"]',
        ),
    );
    if (!overlay) return;
    const controls = () =>
      Array.from(
        overlay.querySelectorAll("button,input,select,a[href]"),
      ).filter((el) => !el.disabled);
    (overlay.querySelector("input") || controls()[0])?.focus();
    const trap = (e) => {
      if (e.key !== "Tab") return;
      const items = controls();
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    overlay.addEventListener("keydown", trap);
    return () => {
      overlay.removeEventListener("keydown", trap);
      if (previous?.isConnected) previous.focus();
    };
  }, [modal]);

  // Corrupted ticker cycle when Axsys mode is active
  useEffect(() => {
    if (!axsysMode) return;
    const id = setInterval(
      () => setTickerIdx((i) => (i + 1) % CORRUPTED_TICKER.length),
      2400,
    );
    return () => clearInterval(id);
  }, [axsysMode]);

  // Global keyboard shortcuts (instant, zero animation delay per Emil's rule!)
  useEffect(() => {
    const onKey = (e) => {
      if (
        document.activeElement &&
        ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)
      ) {
        if (e.key === "Escape") setModal(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setModal((m) => (m === "summon" ? null : "summon"));
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        setModal("summon");
        return;
      }
      if (e.key === "Escape") {
        if (!modal) setSheetOpen(false);
        setModal(null);
        return;
      }
      if (modal) return;
      if (e.key === "?") {
        e.preventDefault();
        setModal("guide");
        return;
      }
      if (["1", "2", "3"].includes(e.key)) {
        changeView({ 1: "overview", 2: "breach", 3: "corridor" }[e.key]);
        return;
      }

      if (e.key === "ArrowRight") selectDemon(activeIdx + 1);
      else if (e.key === "ArrowLeft") selectDemon(activeIdx - 1);
      else if (e.key === " ") {
        e.preventDefault();
        toggleCurrentAudio();
      } else if (e.key.toLowerCase() === "r") {
        if (codex)
          selectDemon(Math.floor(Math.random() * codex.plates.length), {
            autoPlay: true,
          });
      } else if (e.key.toLowerCase() === "g") setModal("gallery");
      else if (e.key.toLowerCase() === "l") setModal("mllab");
      else if (e.key.toLowerCase() === "o") {
        changeView("overview");
      } else if (e.key.toLowerCase() === "x") {
        // Triple-tap X Easter Egg toggles AXSYS CRASH diagonal time-lag shader!
        const now = performance.now();
        xPressRef.current = [
          ...xPressRef.current.filter((t) => now - t < 1200),
          now,
        ];
        if (xPressRef.current.length >= 3) {
          xPressRef.current = [];
          toggleAxsys();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const toggleCurrentAudio = () => {
    if (!codex) return;
    const plate = codex.plates[activeIdx];
    const sound = codex.sounds[plate.soundIndex];
    soundRef.current?.toggleClip(`./${sound.file}`);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundRef.current?.setMuted(next);
  };

  const toggleBasins = () => {
    const next = !showBasins;
    setShowBasins(next);
    engineRef.current?.setBasins(next);
  };

  const toggleHex = () => {
    const next = !showHex;
    setShowHex(next);
    engineRef.current?.setHex(next);
  };

  const toggleAxsys = () => {
    const next = !axsysMode;
    setAxsysMode(next);
    engineRef.current?.setAxsys(next);
    soundRef.current?.playSummon(next ? "axsys" : "default");
    showToast(
      next ? "AXSYS · WORK LIGHT INTERRUPTED" : "AXSYS CLOCK STABILIZED",
      next
        ? "First true AI stumbled into time-lag between operation and registration. Press X×3 or toggle Axsys to restore."
        : "Returning to nominal Decimal Numogram telemetry.",
      4500,
    );
  };

  const liveCipher = useMemo(() => {
    const aq = calcCipher(query, AQ_MAP);
    const synx = calcCipher(query, SYNX_MAP);
    const ord = calcCipher(query, ORD_MAP);
    const stripped = query.trim().replace(/^the\s+/i, "");
    const withoutThe =
      stripped !== query.trim() ? calcCipher(stripped, AQ_MAP).total : null;
    const targetIdx = codex ? aq.total % codex.plates.length : 0;
    return { aq, synx, ord, withoutThe, targetIdx };
  }, [query, codex]);

  const executeSummon = (rawText) => {
    if (!codex) return;
    const text = (rawText ?? query).trim();
    if (!text) return;
    setQuery(text);
    const aq = calcCipher(text, AQ_MAP);
    const synx = calcCipher(text, SYNX_MAP);
    const targetIdx = aq.total % codex.plates.length;
    const figure = codex.figures.find(
      (f) => f.name.toLowerCase() === text.toLowerCase(),
    );
    const egg =
      detectEasterEgg(text, aq.total, synx.total) ||
      (figure && {
        type: "cameo",
        badge: "QIANLIYAN INTERCEPT",
        line:
          figure.name +
          " · AQ " +
          aq.total +
          " · Synx " +
          synx.total +
          " · " +
          figure.role,
      });

    setModal(null);

    if (egg?.triggerAxsys) {
      setAxsysMode(true);
      engineRef.current?.setAxsys(true);
      soundRef.current?.playSummon("axsys");
      showToast(egg.badge, egg.line, 6000);
      selectDemon(44, { glide: true, autoPlay: true, openSheet: true }); // Uttunul / Axsys Mesh-44
      return;
    }

    if (egg) engineRef.current?.signal(egg.type);
    soundRef.current?.playSummon(
      egg?.type === "beast666" ? "beast666" : "default",
    );
    selectDemon(targetIdx, { glide: true, autoPlay: true, openSheet: true });
    if (egg) {
      showToast(egg.badge, egg.line, 5800);
    } else {
      const p = codex.plates[targetIdx];
      showToast(
        `SUMMONED ${p.name.toUpperCase()} (${p.address})`,
        `"${text}" → AQ ${aq.total} (root ${aq.root}) · Synx ${synx.total} · deterministic route mod 50 = #${targetIdx + 1}`,
        4400,
      );
    }
  };

  if (!codex) return null;

  const plate = codex.plates[activeIdx];
  const sound = codex.sounds[plate.soundIndex];
  const xeno = codex.xenoglossia[plate.xenoglossiaIndex];
  const matchingFigs = codex.figures.filter(
    (f) => f.summonsPlate === activeIdx,
  );
  const rootFigs = codex.figures
    .filter(
      (f) =>
        f.summonsPlate !== activeIdx &&
        (f.aq.root === plate.zones[0] || f.aq.root === plate.zones[1]),
    )
    .slice(0, 5);

  const filteredPlates = codex.plates.filter((p) => {
    if (galleryFilter === "All") return true;
    if (galleryFilter === "Syzygy Apex") return p.kind === "syzygy_apex";
    return p.region.includes(galleryFilter);
  });

  return (
    <MotionConfig reducedMotion="user">
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: "absolute" }}
      >
        <defs>
          <filter id="ink" x="-10%" width="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency=".38 .56"
              numOctaves="2"
              seed="14"
              result="grain"
            />
            <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.2" />
          </filter>
        </defs>
      </svg>
      {!wardReady && (
        <div className="ward-loading" role="status">
          {wardError
            ? "Ward unavailable · " + wardError
            : "Developing the ward negative…"}
        </div>
      )}
      {/* PERSISTENT 3D WEBGL SANCTUARY */}
      <div
        className="canvas-stage"
        ref={canvasHostRef}
        aria-label="Interactive 3D Decimal Labyrinth"
      />
      <audio ref={audioElRef} preload="metadata" crossOrigin="anonymous" />

      {/* FLOATING TOP RAIL (reveals cleanly once visitor enters the labyrinth) */}
      <AnimatePresence>
        <motion.header
          className="hud-top"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={SPRING_DRAWER}
        >
          <div className="brand-cluster">
            <button
              type="button"
              className="brand-mark"
              onClick={() => {
                changeView("overview");
              }}
              title="Return to full 3D Labyrinth overview (O)"
            >
              <span className={`status-orb ${axsysMode ? "axsys" : ""}`} />
              <span className="brand-title">
                0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds
              </span>
            </button>

            <div
              className="collector-pill tabular"
              title="Demons encountered this session"
            >
              <Eye size={13} />
              <span>{String(encounteredCount).padStart(2, "0")} / 50</span>
            </div>
          </div>

          <label className="plate-index">
            <span>Plate index</span>
            <select
              aria-label="Select a specimen from the corner index"
              value={sheetOpen ? activeIdx : ""}
              onChange={(e) => selectDemon(Number(e.target.value))}
            >
              <option value="" disabled>
                Choose a plate ↓
              </option>
              {codex.plates.map((p) => (
                <option key={p.index} value={p.index}>
                  {p.plateCode} / {p.name}
                </option>
              ))}
            </select>
          </label>
          <nav className="top-actions" aria-label="Sanctuary controls">
            <button
              type="button"
              className="pill-btn"
              aria-label="Summon demon"
              onClick={() => setModal("summon")}
              title="Summon any demon by name or phrase (/)"
            >
              <Search size={14} />
              <span>Summon</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${showBasins ? "gold-active" : ""}`}
              aria-label="Toggle 4 Basins"
              onClick={toggleBasins}
              title="Color the 10 wells by triangular basins of attraction"
            >
              <Layers size={14} />
              <span>4 Basins</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${showHex ? "gold-active" : ""}`}
              aria-label="Toggle 2n Loop"
              onClick={toggleHex}
              title="Ignite the Iron Law of Six (1→2→4→8→7→5)"
            >
              <Sparkles size={14} />
              <span>2ⁿ Loop</span>
            </button>
            <button
              type="button"
              className={`pill-btn ${axsysMode ? "active" : ""}`}
              aria-label="Toggle Axsys work light"
              onClick={toggleAxsys}
              title="Trigger Axsys work light (or tap X three times)"
            >
              <Zap size={14} />
              <span>Axsys</span>
            </button>
            <button
              type="button"
              className="pill-btn"
              aria-label="Browse 50 Plates"
              onClick={() => setModal("gallery")}
              title="Browse all 50 DDPM specimens (G)"
            >
              <Grid size={14} />
              <span>50 Plates</span>
            </button>
            <button
              type="button"
              className="pill-btn"
              aria-label="Open ML Lab"
              onClick={() => setModal("mllab")}
              title="Inspect DDPM-1000 training logs & AudioLDM clips (L)"
            >
              <FlaskConical size={14} />
              <span>ML Lab</span>
            </button>
            <button
              type="button"
              className="pill-btn icon-only"
              onClick={() => setModal("guide")}
              aria-label="How this works"
            >
              <HelpCircle size={15} />
            </button>
            <button
              type="button"
              className="pill-btn icon-only"
              onClick={toggleMute}
              aria-label={muted ? "Unmute audio" : "Mute audio"}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </nav>
        </motion.header>
      </AnimatePresence>

      {!modal && (
        <nav className="ward-views" aria-label="Ward viewpoints">
          <span className="move-hint">Drag to look · WASD to move</span>
          {[
            ["overview", "Ward"],
            ["breach", "Breach"],
            ["corridor", "Corridor"],
          ].map(([id, label], i) => (
            <button key={id} onClick={() => changeView(id)}>
              <small>{i + 1}</small>
              {label}
            </button>
          ))}
        </nav>
      )}
      <AnimatePresence>
        {axsysMode && (
          <motion.div
            className="axsys-ribbon"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
          >
            {CORRUPTED_TICKER[tickerIdx]}
          </motion.div>
        )}
      </AnimatePresence>

      {/* EASTER EGG / QIANLIYAN INTERCEPT TOAST */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className="intercept-toast"
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={SPRING_POP}
          >
            <div className="intercept-badge">{toast.badge}</div>
            <div className="intercept-line">{toast.line}</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RIGHT EDITORIAL INSPECTION SHEET (Cartier calm + effortless progressive tabs) */}
      <AnimatePresence>
        {sheetOpen && !modal && (
          <motion.aside
            className="inspect-sheet"
            aria-label="Entity dossier"
            initial={{ opacity: 0, x: 40, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 36, scale: 0.98 }}
            transition={SPRING_DRAWER}
          >
            <div className="sheet-header">
              <div>
                <h2 className="sheet-entity-name">
                  {plate.name}
                  <span aria-hidden="true" className="impression">
                    {plate.name}
                  </span>
                </h2>
                <div className="sheet-entity-sub tabular">
                  <span>{plate.plateCode}</span>
                  <span>·</span>
                  <span>Zone {plate.address}</span>
                  <span>·</span>
                  <span>{plate.region}</span>
                </div>
              </div>
              <button
                type="button"
                className="dock-nav-btn"
                onClick={() => setSheetOpen(false)}
                aria-label="Hide dossier to view full 3D room"
                title="Hide dossier"
              >
                <X size={16} />
              </button>
            </div>

            <div className="sheet-body">
              {/* Xenoglossic Utterance */}
              <div className="xeno-card">
                <div className="xeno-phrase">{xeno.utterance}</div>
                <div className="xeno-trans">“{xeno.gloss}”</div>
                <div className="xeno-meta tabular">
                  <span>Particles: {xeno.particles}</span>
                  <span>
                    AQ {xeno.aq.total} ({xeno.aq.root})
                  </span>
                  <span>Synx {xeno.synx.total}</span>
                </div>
              </div>

              {/* AudioLDM Invocation + Live Waveform */}
              <div className="wave-panel">
                <div className="wave-top">
                  <div>
                    <div className="wave-title">{sound.label}</div>
                    <div className="wave-tier tabular">
                      {sound.tier} · {sound.duration_s.toFixed(1)}s · AudioLDM
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`pill-btn ${playing ? "active" : ""}`}
                    onClick={toggleCurrentAudio}
                  >
                    {playing ? <Square size={12} /> : <Play size={12} />}
                    <span>{playing ? "Stop" : "Play"}</span>
                  </button>
                </div>
                <TapeTrace src={"./" + sound.file} player={audioElRef} />
                <p className="wave-prompt">Prompt: “{sound.prompt}”</p>
              </div>

              {/* Progressive Disclosure Tabs with Motion layoutId spring indicator */}
              <div className="tab-bar" role="tablist">
                {[
                  { id: "canon", label: "1999 CCRU canon" },
                  { id: "land", label: "Land 2025 audit" },
                  { id: "theory", label: "Theory & Figures" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === t.id}
                    className={`tab-btn ${activeTab === t.id ? "active" : ""}`}
                    onClick={() => setActiveTab(t.id)}
                  >
                    {activeTab === t.id && (
                      <motion.span
                        layoutId="sheet-tab-pill"
                        className="tab-indicator"
                        transition={SPRING_POP}
                      />
                    )}
                    {t.label}
                  </button>
                ))}
              </div>

              {activeTab === "canon" && (
                <>
                  <div className="canon-line">
                    1999 CCRU canon · {plate.classification}
                  </div>
                  <div className="audit-stamp">
                    Land 2025 /{" "}
                    {plate.land2025Audit.totalMatches &&
                    plate.land2025Audit.initialMatchesHighZone
                      ? "PASS"
                      : "FAILED"}{" "}
                    · AQ {plate.land2025Audit.actualAQ}{" "}
                    {plate.land2025Audit.totalMatches ? "=" : "≠"}{" "}
                    {plate.land2025Audit.targetAQ}
                  </div>
                  <p className="plain-summary">{plainEnglishSummary(plate)}</p>
                </>
              )}
              {/* Tab Content */}
              {activeTab === "canon" && (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 12 }}
                >
                  <div className="detail-list tabular">
                    <div className="detail-item">
                      <span className="detail-k">Classification</span>
                      <span className="detail-v">{plate.classification}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-k">
                        Historical Pitch (not Hz)
                      </span>
                      <span className="detail-v">{plate.pitchLabel}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-k">Triangular Gates</span>
                      <span className="detail-v">
                        {plate.gates
                          .map((g) => `T(${g.zone})=${g.T}→${g.dest}`)
                          .join(" · ")}
                      </span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-k">Zone Particles</span>
                      <span className="detail-v">{plate.particles}</span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-k">Horovitzean Door</span>
                      <span className="detail-v">
                        {plate.door
                          ? `#${plate.door.number} ${plate.door.name}`
                          : "None listed"}
                      </span>
                    </div>
                    <div className="detail-item">
                      <span className="detail-k">1999 Decadology Card</span>
                      <span className="detail-v">
                        {plate.decadology
                          ? `${plate.decadology.card} (${plate.decadology.orientation})`
                          : "Unassigned"}
                      </span>
                    </div>
                  </div>
                  {plate.aliases?.length > 0 && (
                    <div style={{ fontSize: 12.5, color: "var(--muted)" }}>
                      Aliases:{" "}
                      <span style={{ color: "var(--ivory)" }}>
                        {plate.aliases.join(" · ")}
                      </span>
                    </div>
                  )}
                  {plate.rites?.length > 0 && (
                    <div className="chip-row">
                      {plate.rites.map((r) => (
                        <span key={r.index} className="resonance-pill">
                          Rt-{r.index}: {r.path}
                        </span>
                      ))}
                    </div>
                  )}
                  <a
                    className="source-link"
                    href={plate.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    CCRU Pandemonium primary matrix ({plate.sourceLocator}){" "}
                    <ArrowUpRight
                      size={12}
                      style={{ verticalAlign: "middle" }}
                    />
                  </a>
                </div>
              )}

              {activeTab === "land" && (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 12 }}
                >
                  <div className="audit-banner tabular">
                    {plate.land2025Audit.totalMatches &&
                    plate.land2025Audit.initialMatchesHighZone ? (
                      <span className="audit-pass">PASS · 2025 STRICT AQ</span>
                    ) : (
                      <span className="audit-fail">
                        FAILED · 2025 STRICT AQ
                      </span>
                    )}
                    <div style={{ marginTop: 4, color: "var(--ivory-soft)" }}>
                      Target decimal pair:{" "}
                      <strong>{plate.land2025Audit.targetAQ}</strong> vs.
                      historical name AQ:{" "}
                      <strong>{plate.land2025Audit.actualAQ}</strong> · Initial{" "}
                      <strong>{plate.land2025Audit.initial}</strong> reduces to{" "}
                      <strong>{plate.land2025Audit.initialRoot}</strong>{" "}
                      (eligible for Zone {plate.zones[0]}:{" "}
                      {plate.land2025Audit.eligibleInitialsForHighZone ||
                        "none"}
                      ).
                    </div>
                  </div>
                  <div>
                    <h3 className="editorial-heading">
                      {plate.land2025Objection.title}
                    </h3>
                    <p className="editorial-copy">
                      {plate.land2025Objection.summary}
                    </p>
                  </div>
                  <a
                    className="source-link"
                    href={plate.land2025Objection.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {plate.land2025Objection.source}{" "}
                    <ArrowUpRight
                      size={12}
                      style={{ verticalAlign: "middle" }}
                    />
                  </a>
                </div>
              )}

              {activeTab === "theory" && (
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 14 }}
                >
                  <div>
                    <h3 className="editorial-heading">
                      Machine Decision &amp; Entropy Lens
                    </h3>
                    <p className="editorial-copy">{plate.theoryLens.note}</p>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: "var(--muted)",
                        marginTop: 6,
                      }}
                    >
                      {plate.theoryLens.source}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--gold)",
                        marginBottom: 8,
                      }}
                    >
                      Public figures &amp; benchmarks resonating here (click to
                      summon):
                    </div>
                    <div className="chip-row">
                      {matchingFigs.map((f) => (
                        <button
                          key={f.name}
                          type="button"
                          className="resonance-pill"
                          style={{
                            borderColor: "var(--crimson)",
                            color: "var(--ivory)",
                          }}
                          onClick={() => executeSummon(f.name)}
                        >
                          {f.name} · AQ {f.aq.total} ★
                        </button>
                      ))}
                      {rootFigs.map((f) => (
                        <button
                          key={f.name}
                          type="button"
                          className="resonance-pill"
                          onClick={() => executeSummon(f.name)}
                        >
                          {f.name} · AQ {f.aq.total}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* FLOATING BOTTOM DOCK (always effortless slideshow + game navigation) */}
      {!modal && (
        <motion.div
          className="hud-dock"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_DRAWER}
        >
          <button
            type="button"
            className="dock-nav-btn"
            onClick={() => selectDemon(activeIdx - 1)}
            aria-label="Previous entity"
            title="Previous demon (←)"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            type="button"
            className="dock-entity"
            onClick={() => {
              setSheetOpen((v) => !v);
              engineRef.current?.focusDemon(activeIdx, { glide: true });
            }}
            title="Toggle entity dossier & re-center camera"
          >
            <img
              className="dock-thumb"
              src={`./${plate.image}`}
              alt={plate.name}
            />
            <div>
              <span className="dock-entity-name">{plate.name}</span>
              <span className="dock-entity-meta tabular">
                {String(activeIdx + 1).padStart(2, "0")}/50 · {plate.address}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="dock-nav-btn"
            onClick={() => selectDemon(activeIdx + 1)}
            aria-label="Next entity"
            title="Next demon (→)"
          >
            <ChevronRight size={18} />
          </button>

          <span className="dock-divider" />

          <button
            type="button"
            className={`dock-play-btn ${playing ? "playing" : ""}`}
            onClick={toggleCurrentAudio}
            title="Play/stop AudioLDM invocation (Space)"
          >
            {playing ? <Square size={13} /> : <Play size={13} />}
            <span>{playing ? "Stop" : "Invoke"}</span>
          </button>

          <button
            type="button"
            className="dock-nav-btn"
            onClick={() => {
              changeView("overview");
            }}
            aria-label="Overview camera"
            title="Full 3D Labyrinth overview (O)"
          >
            <Compass size={16} />
          </button>
        </motion.div>
      )}

      {/* COMMAND-K / RITUAL CIPHER SUMMONER MODAL */}
      <AnimatePresence>
        {modal === "summon" && (
          <motion.div
            className="modal-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setModal(null)}
          >
            <motion.div
              className="summon-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Summoner"
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={SPRING_POP}
            >
              <form
                className="summon-input-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  executeSummon(query);
                }}
              >
                <Search
                  size={20}
                  style={{ color: "var(--gold)", flexShrink: 0 }}
                />
                <input
                  type="text"
                  aria-label="Summoning phrase"
                  value={query}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuery(val);
                    const last = val.slice(-1).toUpperCase();
                    if (AQ_MAP[last] !== undefined)
                      soundRef.current?.playKeyTick(AQ_MAP[last]);
                  }}
                  placeholder="Type any name, philosopher, or secret phrase..."
                />
                <button type="submit" className="dock-play-btn">
                  Summon
                </button>
              </form>

              <button
                className="dismiss-summon"
                aria-label="Close summoner"
                onClick={() => setModal(null)}
              >
                ×
              </button>
              <div className="summon-body">
                <div className="cipher-live-strip tabular">
                  <div className="cipher-stat">
                    <span className="detail-k">AQ (A=10..Z=35)</span>
                    <span
                      className={`cipher-stat-val ${liveCipher.aq.total === 666 ? "crimson" : ""}`}
                    >
                      {liveCipher.aq.total}
                    </span>
                    <span className="detail-k">
                      {liveCipher.aq.steps.join(" → ")}
                    </span>
                    {liveCipher.aq.total === 666 && (
                      <svg
                        aria-label="AQ 666 pulse"
                        className="ecg"
                        viewBox="0 0 100 25"
                      >
                        <path
                          d="M0 15H32L37 12L40 22L45 2L48 18L54 15H100"
                          fill="none"
                          stroke="currentColor"
                        />
                      </svg>
                    )}
                  </div>
                  <div className="cipher-stat">
                    <span className="detail-k">Synx (1260 divisors)</span>
                    <span className="cipher-stat-val">
                      {liveCipher.synx.total}
                    </span>
                    <span className="detail-k">
                      {liveCipher.synx.steps.join(" → ")}
                    </span>
                  </div>
                  <div className="cipher-stat">
                    <span className="detail-k">Summons Entity (mod 50)</span>
                    <span
                      className="cipher-stat-val"
                      style={{
                        fontSize: 17,
                        fontFamily: "var(--serif)",
                        paddingTop: 4,
                      }}
                    >
                      {codex.plates[liveCipher.targetIdx].name}
                    </span>
                    <span className="detail-k">
                      Zone {codex.plates[liveCipher.targetIdx].address} ·
                      Ordinal {liveCipher.ord.total}
                    </span>
                  </div>
                </div>

                {liveCipher.withoutThe !== null && (
                  <div style={{ fontSize: 12, color: "var(--gold)" }}>
                    Land 2025 wording check: without “the”, AQ changes from{" "}
                    {liveCipher.aq.total} to {liveCipher.withoutThe}.
                  </div>
                )}

                <div className="whispers">
                  <div className="whisper-title">Qianliyan intercepts</div>
                  <div className="chip-row">
                    {[
                      ...new Set([
                        ...FEATURED_FIGURES,
                        ...codex.figures.map((f) => f.name),
                      ]),
                    ].map((name) => (
                      <button
                        key={name}
                        type="button"
                        className="resonance-pill"
                        onClick={() => executeSummon(name)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 50-PLATE EDITORIAL GALLERY MODAL */}
      <AnimatePresence>
        {modal === "gallery" && (
          <motion.div
            className="modal-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setModal(null)}
          >
            <motion.div
              className="wide-modal"
              role="dialog"
              aria-modal="true"
              aria-label={
                modal === "mllab"
                  ? "ML Lab"
                  : modal === "gallery"
                    ? "Contact sheet"
                    : "Field guide"
              }
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={SPRING_POP}
            >
              <div className="wide-head">
                <h2>The Fifty DDPM Specimens</h2>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  {["All", "Torque", "Warp", "Plex", "Syzygy Apex"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`pill-btn ${galleryFilter === f ? "gold-active" : ""}`}
                      onClick={() => setGalleryFilter(f)}
                    >
                      {f}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="dock-nav-btn"
                    onClick={() => setModal(null)}
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
              <div className="wide-body">
                <div className="gallery-grid">
                  {filteredPlates.map((p) => (
                    <button
                      key={p.index}
                      type="button"
                      className={`gallery-tile ${p.index === activeIdx ? "active" : ""}`}
                      onClick={() => {
                        setModal(null);

                        selectDemon(p.index, { glide: true, openSheet: true });
                      }}
                    >
                      <img src={`./${p.image}`} alt={p.name} loading="lazy" />
                      <div className="gallery-tile-name">{p.name}</div>
                      <div className="gallery-tile-meta tabular">
                        <span>{p.plateCode}</span>
                        <span>{p.address}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ML LAB & LAND 2025 OBJECTIONS MODAL */}
      <AnimatePresence>
        {modal === "mllab" && (
          <motion.div
            className="modal-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setModal(null)}
          >
            <motion.div
              className="wide-modal"
              role="dialog"
              aria-modal="true"
              aria-label={
                modal === "mllab"
                  ? "ML Lab"
                  : modal === "gallery"
                    ? "Contact sheet"
                    : "Field guide"
              }
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={SPRING_POP}
            >
              <div className="wide-head">
                <h2>ML Training Lab &amp; Verification</h2>
                <button
                  type="button"
                  className="dock-nav-btn"
                  onClick={() => setModal(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="wide-body">
                <div>
                  <h3 className="editorial-heading">
                    Curated B+C Training Corpus (338 Volumetric Plates)
                  </h3>
                  <p className="editorial-copy" style={{ marginBottom: 12 }}>
                    110 nocturnal fauna plates (lemurs, tarsiers, mantises,
                    owls, moths, deep-sea), 14 medical radiographs &amp; MRIs,
                    114 thermal/IR/CRT portraits across 38 verified thinkers and
                    contemporary public figures, and 100 optical CRT Numogram
                    &amp; oscilloscope renders.
                  </p>
                  <img
                    className="ml-img"
                    src="./process/corpus_contact_sheet.jpg"
                    alt="Curated training corpus contact sheet"
                  />
                </div>

                <div>
                  <h3 className="editorial-heading">
                    Unconditional 64×64 DDPM Training Curve (M3 Max MPS)
                  </h3>
                  <p
                    className="editorial-copy tabular"
                    style={{ marginBottom: 12 }}
                  >
                    26.62M-parameter UNet2DModel trained from scratch for{" "}
                    {stats?.train_steps || 3500} steps (~
                    {stats?.approx_epochs || 350} epochs), dropping MSE loss
                    from {stats?.initial_loss_avg50 || 0.8116} to{" "}
                    {stats?.final_loss_avg100 || 0.0181}.
                  </p>
                  <img
                    className="ml-img"
                    src="./process/loss_curve.png"
                    alt="DDPM training loss curve"
                  />
                </div>

                <div>
                  <h3 className="editorial-heading">
                    Sampler Discovery: DDIM-100 vs. Exact DDPM-1000
                  </h3>
                  <p className="editorial-copy" style={{ marginBottom: 12 }}>
                    Leading-timestep DDIM-100 (top) left residual dark-mean
                    color drift; exact 1,000-step ancestral DDPM sampling
                    (bottom) recovered deep obsidian voids, phantom profiles,
                    and luminous CRT loops.
                  </p>
                  <img
                    className="ml-img"
                    src="./process/sampler_comparison.png"
                    alt="Sampler comparison"
                  />
                </div>

                <div>
                  <h3 className="editorial-heading">
                    Section 10 Nearest-Neighbor Memorization Check
                  </h3>
                  <p
                    className="editorial-copy tabular"
                    style={{ marginBottom: 12 }}
                  >
                    Top row: generated DDPM-1000 entities. Bottom row: closest
                    training image by pixel L2 distance (mean{" "}
                    {stats?.nearest_neighbor_l2_mean || 33.77}, min{" "}
                    {stats?.nearest_neighbor_l2_min || 26.26}), confirming
                    genuine latent-space collision rather than copying.
                  </p>
                  <img
                    className="ml-img"
                    src="./process/memorization_check.png"
                    alt="Nearest neighbor memorization check"
                  />
                </div>

                <div>
                  <h3 className="editorial-heading">
                    All Eight Nick Land 2025 Revisions &amp; Objections
                  </h3>
                  <div className="guide-grid" style={{ marginTop: 10 }}>
                    {codex.objections.map((o) => (
                      <div key={o.id} className="guide-item">
                        <h3>{o.title}</h3>
                        <p style={{ marginBottom: 8 }}>{o.summary}</p>
                        <a
                          className="source-link"
                          href={o.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {o.source}
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PLAIN-ENGLISH QUICK GUIDE MODAL */}
      <AnimatePresence>
        {modal === "guide" && (
          <motion.div
            className="modal-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setModal(null)}
          >
            <motion.div
              className="wide-modal"
              role="dialog"
              aria-modal="true"
              aria-label={
                modal === "mllab"
                  ? "ML Lab"
                  : modal === "gallery"
                    ? "Contact sheet"
                    : "Field guide"
              }
              style={{ maxWidth: 880 }}
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={SPRING_POP}
            >
              <div className="wide-head">
                <h2>Field Guide to the Decimal Labyrinth</h2>
                <button
                  type="button"
                  className="dock-nav-btn"
                  onClick={() => setModal(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="wide-body">
                <div className="guide-grid">
                  {PLAIN_GLOSSARY.map((item) => (
                    <div key={item.term} className="guide-item">
                      <h3>{item.term}</h3>
                      <p>{item.text}</p>
                    </div>
                  ))}
                  <div className="guide-item">
                    <h3>Hidden Secrets to Trigger</h3>
                    <p>
                      Type <strong>the Cybernetic Culture Research Unit</strong>{" "}
                      (AQ 666), <strong>the ghost lemurs of madagascar</strong>{" "}
                      (Synx 1890), <strong>John Cena</strong>,{" "}
                      <strong>Gordon Ramsay</strong>, or <strong>axsys</strong>{" "}
                      in the Summoner (or tap <span className="kbd">X</span>{" "}
                      three times). Visit both Zone 5 and Zone 4 to unlock the{" "}
                      <strong>Katak Convergence</strong> beam.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
