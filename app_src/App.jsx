import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  Menu,
  Play,
  Search,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { ProcessArchive } from "./ProcessArchive.jsx";
import { TapeTrace } from "./audio/TapeTrace.jsx";
import { LabyrinthEngine } from "./world/LabyrinthEngine.js";
import { SoundEngine } from "./audio/SoundEngine.js";
import {
  AQ_MAP,
  SYNX_MAP,
  calcCipher,
  detectEasterEgg,
  CORRUPTED_TICKER,
} from "./data/ciphers.js";
import { wardRegister, resolveSummon } from "./data/wardRegister.js";

const rooms = { overview: "Ward", breach: "Breach", corridor: "Corridor" };
const params = new URLSearchParams(location.search);
const firstRoom = Object.hasOwn(rooms, params.get("view"))
  ? params.get("view")
  : "overview";
const routePlate =
  params.has("plate") && /^\d+$/.test(params.get("plate"))
    ? Math.min(49, Number(params.get("plate")))
    : null;
const proof = ["0", "45", "90"].includes(params.get("proof"));
const panels = ["gallery", "summon", "guide", "mllab", "kit"];
const firstPanel = panels.includes(params.get("modal"))
  ? params.get("modal")
  : routePlate !== null ||
      params.get("enter") === "1" ||
      params.has("view") ||
      params.has("axsys") ||
      proof
    ? null
    : "intro";
const pad = (n) => String(n).padStart(2, "0");

function Instructions() {
  return (
    <dl className="instructions">
      <div>
        <dt>Walk</dt>
        <dd className="for-mouse">
          <kbd>W A S D</kbd>
        </dd>
        <dd className="for-touch">Slide your left thumb</dd>
      </div>
      <div>
        <dt>Look</dt>
        <dd className="for-mouse">
          Mouse <span>or</span> <kbd>Arrow keys</kbd>
        </dd>
        <dd className="for-touch">Swipe on the right</dd>
      </div>
      <div>
        <dt>Read an orb</dt>
        <dd className="for-mouse">
          <kbd>E</kbd> or click as it glows
        </dd>
        <dd className="for-touch">Tap the orb</dd>
      </div>
      <div>
        <dt>Field kit</dt>
        <dd className="for-mouse"><kbd>Esc</kbd> or <kbd>Tab</kbd></dd>
        <dd className="for-touch">Tap Field kit</dd>
      </div>
    </dl>
  );
}

function CloseButton({ onClick, label = "Close" }) {
  return (
    <button
      type="button"
      className="icon-button"
      onClick={onClick}
      aria-label={label}
    >
      <X size={19} />
    </button>
  );
}

export default function App() {
  const [codex, setCodex] = useState(() =>
    window.__CODEX_DATA__ ? wardRegister(window.__CODEX_DATA__) : null,
  );
  const [stats, setStats] = useState(() => window.__TRAINING_STATS__ || null);
  const [modal, setModal] = useState(firstPanel);
  const [sheetOpen, setSheetOpen] = useState(
    routePlate !== null && !firstPanel,
  );
  const [activeIdx, setActiveIdx] = useState(routePlate ?? 14);
  const [ready, setReady] = useState(false);
  const [wardError, setWardError] = useState("");
  const [codexError, setCodexError] = useState(false);
  const [galleryFilter, setGalleryFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showBasins, setShowBasins] = useState(false);
  const [showHex, setShowHex] = useState(false);
  const [axsysMode, setAxsysMode] = useState(params.get("axsys") === "1");
  const [tickerIdx, setTickerIdx] = useState(0);
  const [encounteredCount, setEncounteredCount] = useState(0);
  const [toast, setToast] = useState(null);
  const visited = useRef(new Set());
  const poles = useRef(new Set());
  const canvasHostRef = useRef(null);
  const audioElRef = useRef(null);
  const engineRef = useRef(null);
  const soundRef = useRef(null);
  const toastTimer = useRef(0);
  const xPress = useRef([]);
  const panelRef = useRef(null);
  const hadLock = useRef(false);
  const panelOpen = Boolean(modal || sheetOpen);
  const blockingRef = useRef(panelOpen);
  blockingRef.current = panelOpen;

  useEffect(() => {
    if (codex) return;
    const controller = new AbortController();
    fetch("./data/codex.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error(r.status);
        return r.json();
      })
      .then((data) => setCodex(wardRegister(data)))
      .catch(() => {
        if (!controller.signal.aborted) setCodexError(true);
      });
    return () => controller.abort();
  }, [codex]);

  useEffect(() => {
    if (modal !== "mllab" || stats) return;
    const controller = new AbortController();
    fetch("./process/training_stats.json", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(setStats)
      .catch(() => {});
    return () => controller.abort();
  }, [modal, stats]);

  const notify = useCallback((badge, line) => {
    clearTimeout(toastTimer.current);
    setToast({ badge, line });
    toastTimer.current = setTimeout(() => setToast(null), 5400);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const selectDemon = useCallback(
    (idx, { fromGaze = false, autoPlay = false, snap = false } = {}) => {
      if (!codex) return;
      const total = codex.plates.length;
      const target = ((idx % total) + total) % total;
      const plate = codex.plates[target];
      blockingRef.current = true;
      setActiveIdx(target);
      setModal(null);
      setSheetOpen(true);
      const eng = engineRef.current;
      eng?.focusDemon(target, { fromGaze, snap });
      visited.current.add(target);
      setEncounteredCount(visited.current.size);
      const before = poles.current.has(5) && poles.current.has(4);
      plate.zones.forEach((z) => poles.current.add(z));
      if (!before && poles.current.has(5) && poles.current.has(4)) {
        eng?.unlockKatak();
        notify(
          "Current 5::4",
          "Both poles are wet. The cut in the floor runs to One.",
        );
      }
      const se = soundRef.current;
      if (autoPlay || se?.isPlaying)
        se?.playClip("./" + codex.sounds[plate.soundIndex].file);
    },
    [codex, notify],
  );

  useEffect(() => {
    if (!codex || !canvasHostRef.current) return;
    const se = new SoundEngine();
    se.attachAudioElement(audioElRef.current);
    se.onPlayStateChange = setPlaying;
    soundRef.current = se;
    let eng;
    let live = true;
    try {
      eng = new LabyrinthEngine(canvasHostRef.current, codex, se, {
        onSelectDemon: (idx) => selectDemon(idx, { fromGaze: true }),
      });
      engineRef.current = eng;
      eng.rig.locked = true;
      eng.ready
        .then(() => {
          if (!live) return;
          if (!visited.current.size && firstRoom !== "overview")
            eng.setView(firstRoom);
          if (!visited.current.size && routePlate !== null) {
            eng.focusDemon(routePlate, { snap: true });
            visited.current.add(routePlate);
            codex.plates[routePlate].zones.forEach((z) => poles.current.add(z));
            if (poles.current.has(5) && poles.current.has(4)) eng.unlockKatak();
            setEncounteredCount(visited.current.size);
          }
          if (params.get("axsys") === "1") eng.setAxsys(true);
          if (proof) {
            eng.active = 14;
            const orb = eng.orbs[14];
            eng.rig.focus(
              orb.position,
              orb.scale.x,
              (Number(params.get("proof")) * Math.PI) / 180,
              true,
            );
            eng.optics.film.material.uniforms.halation.value = 0;
          }
          setReady(true);
        })
        .catch((e) => {
          if (live) setWardError(e.message || "unavailable");
        });
    } catch (e) {
      setWardError(e.message || "unavailable");
    }
    return () => {
      live = false;
      engineRef.current = null;
      soundRef.current = null;
      eng?.dispose();
      se.dispose();
    };
  }, [codex, selectDemon]);

  useEffect(() => {
    const rig = engineRef.current?.rig;
    if (!rig) return;
    rig.reading = sheetOpen || proof;
    rig.locked = panelOpen || !ready;
  }, [panelOpen, sheetOpen, ready, codex]);

  useEffect(() => {
    const onLock = () => {
      const locked =
        document.pointerLockElement ===
        canvasHostRef.current?.querySelector("canvas");
      if (hadLock.current && !locked && !blockingRef.current) setModal("kit");
      hadLock.current = locked;
    };
    document.addEventListener("pointerlockchange", onLock);
    return () => document.removeEventListener("pointerlockchange", onLock);
  }, []);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = () =>
      [
        ...panel.querySelectorAll(
          "button:not(:disabled),input,select,a[href],summary",
        ),
      ].filter((el) => el.getClientRects().length);
    const first = panel.querySelector("[data-initial-focus]:not(:disabled)");
    (sheetOpen && !modal ? panel : (first ?? panel)).focus({
      preventScroll: true,
    });
    const trap = (e) => {
      if (e.key !== "Tab") return;
      const list = focusables();
      const last = list.at(-1);
      if (
        e.shiftKey &&
        (document.activeElement === list[0] || document.activeElement === panel)
      ) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        list[0]?.focus();
      }
    };
    panel.addEventListener("keydown", trap);
    return () => panel.removeEventListener("keydown", trap);
  }, [modal, sheetOpen, codex]);

  useEffect(() => {
    if (!axsysMode) return;
    const id = setInterval(
      () => setTickerIdx((i) => (i + 1) % CORRUPTED_TICKER.length),
      3600,
    );
    return () => clearInterval(id);
  }, [axsysMode]);

  function enter() {
    if (!ready || wardError) {
      setSheetOpen(false);
      setModal("kit");
      return;
    }
    setSheetOpen(false);
    setModal(null);
    engineRef.current?.rig.enter();
    requestAnimationFrame(() => {
      if (!blockingRef.current)
        canvasHostRef.current
          ?.querySelector("canvas")
          ?.focus({ preventScroll: true });
    });
  }
  function openPanel(which) {
    blockingRef.current = true;
    setSheetOpen(false);
    setModal(which);
  }
  function changeView(which) {
    engineRef.current?.setView(which);
    setActiveIdx(which === "corridor" ? 4 : 14);
    enter();
  }
  function toggleAudio() {
    if (codex)
      soundRef.current?.toggleClip(
        "./" + codex.sounds[codex.plates[activeIdx].soundIndex].file,
      );
  }
  function toggleMute() {
    soundRef.current?.setMuted(!muted);
    setMuted(!muted);
  }
  function toggleAxsys() {
    engineRef.current?.setAxsys(!axsysMode);
    setAxsysMode(!axsysMode);
    soundRef.current?.playSummon(!axsysMode ? "axsys" : "default");
  }
  function closePanel() {
    if (modal === "intro") {
      if (ready) enter();
      return;
    }
    if (modal === "kit" || sheetOpen) {
      enter();
      return;
    }
    openPanel("kit");
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === "Escape") {
        if (!panelOpen && document.pointerLockElement) return;
        e.preventDefault();
        if (panelOpen) closePanel();
        else openPanel("kit");
        return;
      }
      if (
        e.target.closest?.("input,textarea,select") ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.repeat
      )
        return;
      if (sheetOpen && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        selectDemon(activeIdx + (e.key === "ArrowRight" ? 1 : -1));
        return;
      }
      if (
        (!panelOpen || sheetOpen) &&
        e.code === "Space" &&
        !e.target.closest?.("button,summary")
      ) {
        e.preventDefault();
        toggleAudio();
        return;
      }
      if (modal) return;
      const key = e.key.toLowerCase();
      if (key === "g") openPanel("gallery");
      if (key === "/") {
        e.preventDefault();
        openPanel("summon");
      }
      if (key === "?") openPanel("guide");
      if (key === "tab" && !sheetOpen) {
        e.preventDefault();
        openPanel("kit");
      }
      if (["1", "2", "3", "o"].includes(key) && ready)
        changeView(
          { 1: "overview", 2: "breach", 3: "corridor", o: "overview" }[key],
        );
      if (key === "r" && codex)
        selectDemon(Math.floor(Math.random() * codex.plates.length), {
          autoPlay: true,
        });
      if (key === "x") {
        const now = performance.now();
        xPress.current = [...xPress.current.filter((t) => now - t < 1200), now];
        if (xPress.current.length >= 3) {
          xPress.current = [];
          toggleAxsys();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!codex)
    return (
      <main className="no-register" role="status">
        {codexError ? (
          <>
            The register could not be opened.{" "}
            <button onClick={() => location.reload()}>Try again</button>
          </>
        ) : (
          "Opening the register…"
        )}
      </main>
    );
  const plate = codex.plates[activeIdx];
  const sound = codex.sounds[plate.soundIndex];
  const xeno = codex.xenoglossia[plate.xenoglossiaIndex];
  const aq = calcCipher(query, AQ_MAP);
  const synx = calcCipher(query, SYNX_MAP);
  const summonIdx = resolveSummon(codex.plates, query);
  function summon(text) {
    if (!text.trim()) return;
    const index = resolveSummon(codex.plates, text);
    const a = calcCipher(text, AQ_MAP),
      s = calcCipher(text, SYNX_MAP);
    const egg = detectEasterEgg(text, a.total, s.total);
    if (egg?.triggerAxsys) {
      setAxsysMode(true);
      engineRef.current?.setAxsys(true);
    }
    if (egg) engineRef.current?.signal(egg.type);
    soundRef.current?.playSummon(egg?.triggerAxsys ? "axsys" : egg?.type);
    selectDemon(index, { autoPlay: true });
    notify(
      egg?.badge || "Transmission received",
      egg?.line ||
        codex.plates[index].name +
          " answers at " +
          codex.plates[index].address +
          ".",
    );
  }
  const needle = search.trim().toLowerCase();
  const regionPlates = codex.plates.filter(
    (p) =>
      galleryFilter === "All" ||
      (galleryFilter === "Syzygy"
        ? p.kind === "syzygy_apex"
        : p.region.includes(galleryFilter)),
  );
  const norm = (value) =>
    (value || "").trim().toLowerCase().replace(/[’‘]/g, "'");
  const exact =
    needle &&
    regionPlates.find((p) =>
      [p.name, p.formerName, p.plateCode].some(
        (value) => norm(value) === norm(needle),
      ),
    );
  const filtered = exact
    ? [exact]
    : regionPlates.filter((p) =>
        [
          p.name,
          p.formerName,
          ...(p.aliases || []),
          p.address,
          p.plateCode,
        ].some((s) => norm(s).includes(norm(needle))),
      );
  const entryNames = codex.figures.filter((f) => f.summonsPlate === activeIdx);
  const surface = modal || (sheetOpen ? "sheet" : null);
  const canWalk = ready && !wardError;
  return (
    <>
      <div
        ref={canvasHostRef}
        className={"canvas-stage" + (!surface && canWalk ? " aim-visible" : "")}
        aria-label="The flooded ward"
        inert={panelOpen || undefined}
      />
      <audio ref={audioElRef} preload="metadata" crossOrigin="anonymous" />
      {!surface && (
        <>
          <header className="ward-hud">
            <div className="hud-location">
              <i className={"pilot" + (axsysMode ? " axsys" : "")} />
              <span>Flooded ward</span>
            </div>
            <button className="kit-trigger" onClick={() => openPanel("kit")}>
              <Menu size={16} /> Field kit
            </button>
          </header>
          <div className="field-counter">
            <span>
              {pad(encounteredCount)} / {codex.plates.length}
            </span>{" "}
            plates read
          </div>
          <div className="touch-pad" aria-hidden="true">
            <span>Walk</span>
          </div>
          {axsysMode && (
            <p className="axsys-ribbon">{CORRUPTED_TICKER[tickerIdx]}</p>
          )}
          {wardError && (
            <div className="lost-world">
              <p>The ward is out of reach.</p>
              <button onClick={() => openPanel("gallery")}>
                Open the plate register
              </button>
            </div>
          )}
        </>
      )}
      {surface && (
        <div className={"veil veil-" + surface}>
          <section
            key={surface}
            className={"panel panel-" + surface}
            role="dialog"
            aria-modal="true"
            aria-labelledby="panel-title"
            ref={panelRef}
            tabIndex={-1}
          >
            {surface === "intro" && (
              <>
                <div className="intake-title">
                  <span className="accession">{codex.title}</span>
                  <h1 id="panel-title">
                    The flooded
                    <br />
                    <em>ward.</em>
                  </h1>
                </div>
                <p className="intro-copy">
                  Fifty negatives are suspended in the dark. Hold your light on
                  one. When its skin brightens, you can read the plate and hear
                  what the room kept.
                </p>
                <Instructions />
                <div className="entry-actions">
                  {wardError ? (
                    <p role="status">
                      The ward is out of reach. Its plates are still here.
                    </p>
                  ) : (
                    <button
                      className="primary"
                      disabled={!ready}
                      data-initial-focus
                      onClick={enter}
                    >
                      {ready ? "Enter the ward" : "Developing the ward…"}{" "}
                      <ArrowRight size={17} />
                    </button>
                  )}
                  <button
                    className="underlink"
                    onClick={() => openPanel("gallery")}
                  >
                    Open the register
                  </button>
                </div>
              </>
            )}
            {surface === "kit" && (
              <>
                <header className="panel-head">
                  <h2 id="panel-title">Field kit</h2>
                  {canWalk && (
                    <CloseButton onClick={enter} label="Return to the ward" />
                  )}
                </header>
                <div className="kit-list">
                  <button onClick={() => openPanel("gallery")}>
                    <BookOpen />
                    <span>
                      Plate register{" "}
                      <small>
                        {encounteredCount} of {codex.plates.length} read
                      </small>
                    </span>
                    <kbd>G</kbd>
                  </button>
                  <button onClick={() => openPanel("summon")}>
                    <AudioLines />
                    <span>
                      Summoner <small>Call a name through the line</small>
                    </span>
                    <kbd>/</kbd>
                  </button>
                  <button onClick={() => openPanel("guide")}>
                    <Fingerprint />
                    <span>
                      Field notes <small>Handling and navigation</small>
                    </span>
                    <kbd>?</kbd>
                  </button>
                </div>
                <fieldset>
                  <legend>Passages</legend>
                  <div className="switch-row">
                    {Object.entries(rooms).map(([id, name]) => (
                      <button
                        key={id}
                        disabled={!canWalk}
                        onClick={() => changeView(id)}
                      >
                        {name}
                        <ArrowUpRight size={13} />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>Instruments</legend>
                  <div className="switch-row">
                    <button
                      aria-pressed={showBasins}
                      onClick={() => {
                        engineRef.current?.setBasins(!showBasins);
                        setShowBasins(!showBasins);
                      }}
                    >
                      Basin lights
                    </button>
                    <button
                      aria-pressed={showHex}
                      onClick={() => {
                        engineRef.current?.setHex(!showHex);
                        setShowHex(!showHex);
                      }}
                    >
                      Hex circuit
                    </button>
                    <button aria-pressed={axsysMode} onClick={toggleAxsys}>
                      Axsys
                    </button>
                    <button
                      aria-pressed={muted}
                      aria-label={muted ? "Unmute audio" : "Mute audio"}
                      onClick={toggleMute}
                    >
                      {muted ? <VolumeX /> : <Volume2 />}
                      {muted ? "Muted" : "Sound"}
                    </button>
                  </div>
                </fieldset>
                {canWalk && (
                  <button className="primary" onClick={enter}>
                    Return to the ward <ArrowRight size={17} />
                  </button>
                )}
              </>
            )}
            {surface === "guide" && (
              <>
                <header className="panel-head">
                  <h2 id="panel-title">Field notes</h2>
                  <CloseButton onClick={closePanel} />
                </header>
                <p className="body-serif">
                  The light catches on the negatives. Keep one in sight until it
                  brightens, then open it to find the exposure and its tape.
                </p>
                <Instructions />
                <p className="guide-controls for-mouse">
                  <kbd>Esc</kbd> or <kbd>Tab</kbd> opens your field kit.{" "}
                  <kbd>G</kbd> opens the register. <kbd>/</kbd> reaches the
                  summoner. Use <kbd>1</kbd>, <kbd>2</kbd> and <kbd>3</kbd> to
                  cross between passages.
                </p>
                <p className="guide-controls for-touch">
                  Use the field kit to open the register, call a name, or cross
                  between passages.
                </p>
                <p className="body-serif">
                  Each address is a pair of zones. In the central circuit the
                  current loops. Warp and Plex lie beyond it. Visit Five and
                  Four to wake the cut that runs to One.
                </p>
                <button
                  className="primary"
                  onClick={canWalk ? enter : () => openPanel("gallery")}
                >
                  {canWalk ? "Return to the ward" : "Open the register"}
                  <ArrowRight size={17} />
                </button>
              </>
            )}
            {surface === "gallery" && (
              <>
                <header className="panel-head">
                  <div>
                    <span className="accession">Contact sheet</span>
                    <h2 id="panel-title">Plate register</h2>
                  </div>
                  <CloseButton onClick={closePanel} label="Close register" />
                </header>
                <div className="register-tools">
                  <label className="register-search">
                    <Search size={16} />
                    <input
                      type="search"
                      aria-label="Find a plate by name or address"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Name or address"
                    />
                  </label>
                  <div
                    className="switch-row"
                    role="group"
                    aria-label="Filter plates"
                  >
                    {["All", "Torque", "Warp", "Plex", "Syzygy"].map((f) => (
                      <button
                        key={f}
                        aria-pressed={galleryFilter === f}
                        onClick={() => setGalleryFilter(f)}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="gallery-grid">
                  {filtered.map((p) => (
                    <button
                      key={p.index}
                      className="gallery-tile"
                      onClick={() => selectDemon(p.index)}
                    >
                      <img src={"./" + p.image} alt="" loading="lazy" />
                      <span className="tile-code">
                        {p.plateCode}
                        <span>{p.address}</span>
                      </span>
                      <span className="gallery-tile-name">{p.name}</span>
                      {p.formerName && (
                        <span className="tile-alias">{p.formerName}</span>
                      )}
                    </button>
                  ))}
                  {!filtered.length && (
                    <div className="empty-register">
                      <p>No plates under that name or address.</p>
                      <button
                        className="underlink"
                        onClick={() => {
                          setSearch("");
                          setGalleryFilter("All");
                        }}
                      >
                        Show all plates
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
            {surface === "summon" && (
              <>
                <header className="panel-head">
                  <h2 id="panel-title">Summoner</h2>
                  <CloseButton onClick={closePanel} />
                </header>
                <p className="body-serif">
                  Speak a name into the line. Its numbers carry the call to a
                  plate.
                </p>
                <form
                  className="summon-input-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    summon(query);
                  }}
                >
                  <input
                    data-initial-focus
                    aria-label="Summoning phrase"
                    placeholder="A name or phrase"
                    value={query}
                    autoComplete="off"
                    onChange={(e) => {
                      setQuery(e.target.value);
                      const value =
                        AQ_MAP[e.target.value.slice(-1).toUpperCase()];
                      if (value !== undefined)
                        soundRef.current?.playKeyTick(value);
                    }}
                  />
                  <button
                    className="primary"
                    disabled={!query.trim()}
                    type="submit"
                  >
                    Summon <ArrowRight size={15} />
                  </button>
                </form>
                {query.trim() && (
                  <div className="cipher-live-strip">
                    <div>
                      <small>AQ</small>
                      <strong>{aq.total}</strong>
                      <span>{aq.steps.join(" → ")}</span>
                    </div>
                    <div>
                      <small>Synx</small>
                      <strong>{synx.total}</strong>
                      <span>{synx.steps.join(" → ")}</span>
                    </div>
                    <div>
                      <small>Receiver</small>
                      <strong>{codex.plates[summonIdx].name}</strong>
                      <span>
                        {codex.plates[summonIdx].plateCode} ·{" "}
                        {codex.plates[summonIdx].address}
                      </span>
                    </div>
                  </div>
                )}
                <details className="paper-fold">
                  <summary>Intercepted names</summary>
                  <div className="whispers">
                    {[
                      ...new Set([
                        "axsys",
                        "the Cybernetic Culture Research Unit",
                        "the ghost lemurs of madagascar",
                        ...codex.figures.map((f) => f.name),
                      ]),
                    ].map((n) => (
                      <button
                        key={n}
                        onClick={() => {
                          setQuery(n);
                          summon(n);
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </details>
              </>
            )}
            {surface === "sheet" && (
              <>
                <header className="sheet-bar">
                  <button onClick={() => openPanel("gallery")}>
                    <BookOpen size={15} /> Register
                  </button>
                  <CloseButton onClick={closePanel} label="Close plate" />
                </header>
                <div className="sheet-content" key={activeIdx}>
                  <div className="plate-heading">
                    <span className="accession">
                      {plate.plateCode} / {plate.address}
                    </span>
                    <h2 className="sheet-entity-name" id="panel-title">
                      {plate.name}
                    </h2>
                    {plate.formerName && (
                      <p className="former-name">
                        Previously known as {plate.formerName}
                      </p>
                    )}
                  </div>
                  <figure className="negative">
                    <img
                      src={"./" + plate.image}
                      alt={"Original exposure of " + plate.name}
                    />
                    <figcaption>
                      <span>{plate.region}</span>
                      <span>{plate.classification}</span>
                    </figcaption>
                  </figure>
                  <blockquote>
                    <p>{xeno.utterance}</p>
                    <cite>“{xeno.gloss}”</cite>
                  </blockquote>
                  <div className="tape-unit">
                    <div className="tape-head">
                      <div>
                        <span className="accession">
                          Tape {pad(plate.soundIndex + 1)}
                        </span>
                        <h3>{sound.label}</h3>
                      </div>
                      <button
                        className="icon-button"
                        aria-label={playing ? "Stop tape" : "Play tape"}
                        onClick={toggleAudio}
                      >
                        {playing ? <Square size={15} /> : <Play size={15} />}
                      </button>
                    </div>
                    <TapeTrace src={"./" + sound.file} player={audioElRef} />
                  </div>
                  <details className="paper-fold">
                    <summary>Field markings</summary>
                    <dl className="markings">
                      {[
                        ["Address", plate.address],
                        ["AQ", plate.ciphers.aq.total],
                        ["Synx", plate.ciphers.synx.total],
                        ["Pitch", plate.pitchLabel],
                        ["Particles", plate.particles],
                        [
                          "Gates",
                          plate.gates
                            .map((g) => g.zone + " → " + g.dest)
                            .join(" · "),
                        ],
                        ["Door", plate.door?.name],
                        ["Card", plate.decadology?.card],
                        ["Rites", plate.rites?.map((r) => r.path).join(" · ")],
                        ["Other names", plate.aliases?.join(" · ")],
                      ]
                        .filter(([, v]) => v != null && v !== "")
                        .map(([label, value]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                  {entryNames.length > 0 && (
                    <details className="paper-fold">
                      <summary>Intercepts</summary>
                      <div className="whispers">
                        {entryNames.map((f) => (
                          <button key={f.name} onClick={() => summon(f.name)}>
                            {f.name} · {f.aq.total}
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
                <footer className="sheet-footer">
                  <button
                    className="icon-button"
                    aria-label="Previous plate"
                    onClick={() => selectDemon(activeIdx - 1)}
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <span>
                    Plate {pad(activeIdx + 1)} / {codex.plates.length}
                  </span>
                  <button
                    className="icon-button"
                    aria-label="Next plate"
                    onClick={() => selectDemon(activeIdx + 1)}
                  >
                    <ChevronRight size={19} />
                  </button>
                </footer>
              </>
            )}
            {surface === "mllab" && (
              <>
                <header className="panel-head">
                  <h2 id="panel-title">ML Training Lab &amp; Verification</h2>
                  <CloseButton onClick={closePanel} />
                </header>
                <div className="course-content">
                  <ProcessArchive codex={codex} stats={stats} />
                </div>
              </>
            )}
          </section>
        </div>
      )}
      {toast && (
        <div role="status" className="intercept-toast">
          <span className="intercept-badge">{toast.badge}</span>
          {toast.line}
        </div>
      )}
    </>
  );
}
