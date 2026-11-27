import React, { useId, useState } from "react";
import {
  AQ_MAP,
  BASIN_META,
  CURRENTS,
  GATES,
  HEX_ORDER,
  SYZYGIES,
  ZONE_3D,
  calcCipher,
  floorRouteAt,
  regionOf,
} from "./data/ciphers.js";
import {
  diagramURL,
  marginalia,
  matrixURL,
  negativeMarks,
  readings,
  zoneURL,
} from "./data/concordance.js";
import "./concordance.css";

const positions = Object.fromEntries(
  Object.entries(ZONE_3D).map(([key, [x, , z]]) => [
    key,
    [148 + x * 9.65, 173 + z * 8.25],
  ]),
);
const operations = ["Twin", "Current", "Gate", "Circuit", "Basin"];
const contactName = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
];

function Source({ href, children }) {
  return (
    <a className="cc-source" href={href} rel="noreferrer" target="_blank">
      {children} ↗
    </a>
  );
}

function Switches({ choices, value, onChange, label }) {
  return (
    <div className="cc-switches" role="group" aria-label={label}>
      {choices.map((name) => (
        <button
          type="button"
          key={name}
          aria-pressed={value === name}
          onClick={() => onChange(name)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function linkPath(a, b, bend = 0) {
  const [ax, ay] = positions[a],
    [bx, by] = positions[b];
  if (a === b)
    return `M ${ax + 8},${ay - 5} C ${ax + 42} ${ay - 34} ${ax + 46} ${ay + 28} ${ax + 12} ${ay + 6}`;
  const length = Math.hypot(bx - ax, by - ay);
  const dx = (bx - ax) / length,
    dy = (by - ay) / length;
  return `M ${ax + dx * 13} ${ay + dy * 13} Q ${(ax + bx) / 2 - dy * bend} ${(ay + by) / 2 + dx * bend} ${bx - dx * 15} ${by - dy * 15}`;
}

function gateWalk(start) {
  const walk = [start];
  while (true) {
    const next = GATES[walk.at(-1)].to;
    const repeated = walk.includes(next);
    walk.push(next);
    if (repeated) return walk;
  }
}

function Chart({ zone, choose, mode, visited }) {
  const marker = useId().replace(/:/g, "");
  const pair = SYZYGIES.find((p) => p.includes(zone)),
    [high, low] = pair;
  let routes = [];
  if (mode === "Current")
    routes = [
      [high, high - low],
      [low, high - low],
    ];
  if (mode === "Twin") routes = [[zone, 9 - zone]];
  if (mode === "Gate") routes = [[zone, GATES[zone].to]];
  if (mode === "Basin") {
    const route = gateWalk(zone);
    routes = route.slice(1).map((to, i) => [route[i], to]);
  }
  if (mode === "Circuit")
    routes = HEX_ORDER.map((from, i) => [from, HEX_ORDER[(i + 1) % 6]]);
  return (
    <svg
      className="cc-chart"
      viewBox="0 0 300 340"
      aria-label="Ten-zone floor plan. Choose a numbered well."
    >
      <defs>
        <pattern
          id={marker + "grid"}
          patternUnits="userSpaceOnUse"
          width="17"
          height="17"
        >
          <path d="M0 2V0H2" fill="none" stroke="#beb292" strokeWidth=".65" />
        </pattern>
        <marker
          id={marker}
          viewBox="0 0 8 8"
          refX="6"
          refY="4"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path
            d="M1 1L7 4L1 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </marker>
      </defs>
      <rect
        width="300"
        height="340"
        fill={`url(#${marker}grid)`}
        opacity=".32"
      />
      <g className="cc-map-type">
        <text x="9" y="21">
          WARP
        </text>
        <text x="9" y="90">
          TORQUE
        </text>
        <text x="9" y="282">
          PLEX
        </text>
        <path d="M9 28h17m-17 68h17m-17 193h17" />
      </g>
      {SYZYGIES.map(([a, b]) => (
        <path key={a} d={linkPath(a, b)} className="cc-sleeper" />
      ))}
      {routes
        .filter(([a, b]) => !(mode === "Gate" && a === 0 && b === 0))
        .map(([a, b], i) => (
          <path
            className={"cc-route cc-route-" + mode.toLowerCase()}
            d={linkPath(a, b, mode === "Twin" ? 0 : 14)}
            key={i}
            markerEnd={`url(#${marker})`}
          />
        ))}
      {Object.entries(positions).map(([s, [x, y]]) => {
        const z = Number(s);
        return (
          <g
            className={"cc-node" + (zone === z ? " cc-focused" : "")}
            key={z}
            transform={`translate(${x},${y})`}
            role="button"
            tabIndex="0"
            aria-label={
              "Zone " + z + (visited.has(z) ? ", visited" : ", unvisited")
            }
            aria-pressed={z === zone}
            onClick={() => choose(z)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                choose(z);
              }
            }}
          >
            <circle r="17" className="cc-hit" />
            <circle r="11" className="cc-contact" />
            {visited.has(z) && (
              <path className="cc-visited" d="M-4 15l2 2 5-5" />
            )}
            <text y="4.8" textAnchor="middle">
              {z}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function FieldDiagram({
  codex,
  visitedZones = [],
  initialZone = 5,
  onOpenPlate,
  onTrace,
}) {
  const [zone, setZone] = useState(
    Number.isInteger(initialZone) && initialZone >= 0 && initialZone <= 9
      ? initialZone
      : 5,
  );
  const [mode, setMode] = useState("Twin");
  const visited = new Set(visitedZones);
  const curr = CURRENTS.find((c) => c.from.includes(zone));
  const physicalRoute = floorRouteAt(mode.toLowerCase(), zone);
  const [high, low] = curr.from,
    dest = high - low,
    gate = GATES[zone];
  const peer = 9 - zone,
    pairReady = visited.has(high) && visited.has(low);
  const basin = gateWalk(zone);
  const region = regionOf(zone);
  const at = codex.zones.find((z) => z.zone === zone);
  const zonePlates = codex.plates.filter((p) => p.zones.includes(zone));
  const ownGate =
    zone === 0
      ? "0"
      : Array.from({ length: zone }, (_, i) => i + 1).join(" + ");
  const wellHint =
    "Aim at a numbered contact in the room. Press E or tap the contact to mark a visit.";
  return (
    <div className="cc-field">
      <div className="cc-chart-plate">
        <div className="cc-folio">
          <span>Five pairs</span>
          <span>Floor survey</span>
        </div>
        <Chart zone={zone} choose={setZone} mode={mode} visited={visited} />
        <div className="cc-chart-key">
          <span>✓ visited in the ward</span>
          <span>{visited.size} / 10</span>
        </div>
      </div>
      <div className="cc-measure">
        <p className="cc-folio">
          Zone {zone} · {region} · {at.particle}
        </p>
        <h3 className="cc-title">{contactName[zone]}</h3>
        <Switches
          choices={operations}
          value={mode}
          onChange={setMode}
          label="Diagram operation"
        />
        <div className="cc-instruction" aria-live="polite">
          {mode === "Twin" && (
            <>
              <h4>
                {high} + {low} = 9
              </h4>
              <p>
                The ten zones pair off by nines. Each well has exactly one twin.
                The joining line is a syzygy. Crossing it takes you from{" "}
                {contactName[zone]} to {contactName[peer]}.
              </p>
              <button type="button" onClick={() => setZone(peer)}>
                Follow twin to {contactName[peer]} ↗
              </button>
            </>
          )}
          {mode === "Current" && (
            <>
              <h4>
                {high} − {low} = {dest}
              </h4>
              <p>
                {curr.name.split(" (")[0]} runs from the pair {high}::{low} to{" "}
                {contactName[dest]}. Touch both poles in the room to complete
                the contact.
              </p>
              <p className="cc-contact-state">
                {curr.from
                  .map(
                    (n) =>
                      `${contactName[n]} ${visited.has(n) ? "visited" : "untouched"}`,
                  )
                  .join(" / ")}
              </p>
              <button type="button" onClick={() => setZone(dest)}>
                Read destination {dest} ↗
              </button>
              {onTrace && (
                <button
                  type="button"
                  disabled={!pairReady}
                  onClick={() => onTrace(physicalRoute)}
                >
                  Trace {physicalRoute.label} on the floor
                </button>
              )}
            </>
          )}
          {mode === "Gate" && (
            <>
              <h4>
                {gate.value} → {gate.to}
              </h4>
              <p>
                {zone === 0 ? (
                  "Zero’s triangular value is zero. Its gate is disputed in the source tradition. The ward leaves the contact unwired."
                ) : (
                  <>
                    Count from one to {zone} and add the numbers.{" "}
                    <span className="cc-math">
                      {ownGate} = {gate.value}.
                    </span>{" "}
                    The digits reduce to {gate.to}. This channel starts at a
                    single zone.
                  </>
                )}
              </p>
              {zone !== 0 && (
                <button type="button" onClick={() => setZone(gate.to)}>
                  Read destination {gate.to} ↗
                </button>
              )}
              {physicalRoute && onTrace && (
                <button
                  type="button"
                  disabled={!visited.has(zone)}
                  onClick={() => onTrace(physicalRoute)}
                >
                  Trace {physicalRoute.label} on the floor
                </button>
              )}
            </>
          )}
          {mode === "Circuit" && (
            <>
              <h4>1 · 2 · 4 · 8 · 7 · 5</h4>
              <p>
                Double each number and add its digits until one digit remains.
                Starting at One produces these six positions and returns to One.
                They form the central Time-Circuit, Torque.
              </p>
              <p>
                Six and Three belong to Warp. Nine and Zero belong to Plex. The
                basic operations give the outer regions no route back into
                Torque or each other.
              </p>
              <details className="cc-fold">
                <summary>What the pair addresses count</summary>
                <p>
                  Read each address as a decimal number. The central pairs give
                  81 + 72 + 54 = 207. The outer pairs give 90 + 63 = 153.
                  Together the five addresses give 360.
                </p>
                <Source href="https://www.youtube.com/watch?v=rTTiYO2IQqg&t=4762s">
                  Land · II, 1:19:22
                </Source>
              </details>
            </>
          )}
          {mode === "Basin" && (
            <>
              <h4>{basin.join(" → ")}</h4>
              <p>
                Starting at {contactName[zone]}, follow only the outgoing
                triangular gates. The chain eventually repeats. All wells that
                end in the same loop form one basin.
              </p>
              <p className="cc-math">{BASIN_META[zone].label}</p>
              {zone === 0 && (
                <p>
                  The isolated Zero basin uses the arithmetic convention T(0) =
                  0.
                </p>
              )}
            </>
          )}
        </div>
        <details className="cc-fold">
          <summary>Survey notes</summary>
          <p>
            {wellHint} Diagram selections leave the physical contact untouched.
          </p>
          <label className="cc-selector">
            Read a numbered well
            <select
              value={zone}
              onChange={(e) => setZone(Number(e.target.value))}
            >
              {contactName.map((name, i) => (
                <option key={name} value={i}>
                  {i} · {name}
                </option>
              ))}
            </select>
          </label>
          <p>
            Particle {at.particle}.{" "}
            {at.particleNote ? at.particleNote + ". " : ""}The zone record
            associates this well with {at.planetaryAttribution}.
          </p>
          <Source href={zoneURL(zone)}>CCRU · Zone {zone}</Source>
          <Source href={diagramURL}>Decimal Numogram</Source>
        </details>
        <details className="cc-fold">
          <summary>
            Plates touching {contactName[zone]} ({zonePlates.length})
          </summary>
          <div className="cc-inventory">
            {zonePlates.map((p) => (
              <button
                key={p.index}
                type="button"
                onClick={() => onOpenPlate?.(p.index)}
              >
                {p.name}{" "}
                <small>
                  {p.address} / {p.plateCode}
                </small>
              </button>
            ))}
          </div>
        </details>
      </div>
    </div>
  );
}

function Reading({ item }) {
  return (
    <article className="cc-reading">
      <p className="cc-folio">{item.place}</p>
      <h4>{item.title}</h4>
      <p className="cc-byline">{item.author}</p>
      <p>{item.text}</p>
      {[item.ref, item.secondRef].filter(Boolean).map(([label, href]) => (
        <Source key={href} href={href}>
          {label}
        </Source>
      ))}
    </article>
  );
}

function Margin({ note }) {
  return (
    <article className="cc-reading">
      <h4>{note.title}</h4>
      <p>{note.text}</p>
      {note.refs.map(([label, href]) => (
        <Source key={href} href={href}>
          {label}
        </Source>
      ))}
    </article>
  );
}

const meshAnnotations = {
  0: "In the old card game this is the one call that can end a round without loss. The first door leads through the body at the dorsal spine.",
  1: "The two rites run the pair’s operation through the body. One turns sight backward; the other searches a datacomb by counting time.",
  2: "The matrix places this creature where waters divide. Its three rites move from breath to capture to the stillness that keeps a swimmer afloat.",
  14: "Katak gathers two paths into the same ending. In the matrix one rite circles itself and carries no numerical route. The other writes the panic as 418725. The Joker occupies the place where a numbered card might have stood.",
};
function Historical({ plate, codex, onOpenDiagram }) {
  const isMesh = plate.kind === "pandemonium_entity";
  const [a, b] = plate.zones;
  const paired = codex.plates.find(
    (p) => p.index !== plate.index && p.address === plate.address,
  );
  const facts = [
    ["Class", plate.classification],
    ["Pitch label", plate.pitchLabel],
    ["Regions", plate.region],
    ["Zone particles", plate.particles],
    [
      "Triangular channels",
      plate.gates.map(({ zone, T, dest }) => (
        <div className="cc-gate-line" key={zone}>
          {zone === 0 ? (
            "Zero · T(0) = 0. The historical gate is disputed."
          ) : (
            <>
              {contactName[zone]} ·{" "}
              {Array.from({ length: zone }, (_, i) => i + 1).join(" + ")} = {T}
              {T !== dest ? " → " + dest : " · arrives at " + contactName[dest]}
            </>
          )}
        </div>
      )),
    ],
    [
      "Gate basins",
      [...new Set(plate.basins)]
        .map((s) => s.replaceAll("<->", "↔").replaceAll("->", "→"))
        .join(" / "),
    ],
    [
      "Door",
      plate.door &&
        [
          plate.door.number,
          plate.door.name,
          plate.door.planet,
          plate.door.spinalLevel,
        ]
          .filter(Boolean)
          .join(" · "),
    ],
    [
      "Decadology",
      plate.decadology &&
        [
          plate.decadology.card,
          "cluster " + plate.decadology.cluster,
          plate.decadology.orientation,
        ]
          .filter(Boolean)
          .join(" · "),
    ],
    [
      "Current marks",
      plate.currents
        .map((c) =>
          c.relation === "projects_to_zone"
            ? "projects to Zone " + c.current
            : c.relation + " " + c.current,
        )
        .join(" / "),
    ],
    [
      "Gate marks",
      plate.gateRelations
        .map((g) => g.relation + " " + g.gates.join(", "))
        .join(" / "),
    ],
    [
      "Rites",
      plate.rites
        .map(
          (r) =>
            "Rt-" +
            r.index +
            " [" +
            r.path +
            "]" +
            (r.orientation ? " " + r.orientation : ""),
        )
        .join(" / "),
    ],
    ["Other inscriptions", isMesh ? plate.aliases.join(", ") : null],
  ];
  return (
    <>
      <p className="cc-folio">
        {isMesh
          ? "CCRU · Pandemonium Matrix"
          : "Ward supplement · nine-sum exposure"}
      </p>
      <h4 className="cc-leaf-title">{plate.formerName}</h4>
      <p>
        {isMesh
          ? meshAnnotations[plate.index] ||
            `The matrix enters ${plate.formerName} at ${plate.address}, a span between ${contactName[a]} and ${contactName[b]}. Its two leads reach ${regionOf(a) === regionOf(b) ? regionOf(a) : regionOf(a) + " and " + regionOf(b)}.`
          : `This plate gives the whole twin-pair ${a}::${b} a body of its own. The historical entity at the same address is ${paired?.formerName}. Its matrix entry and this ward exposure have separate accession numbers.`}
      </p>
      <dl className="cc-rulebook">
        {facts
          .filter(([, v]) => v != null && v !== "")
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <details className="cc-fold" open>
        <summary>
          {isMesh ? "Read the historical name" : "Read the earlier ward label"}
        </summary>
        <p>
          The ward receiver reads the spelling <i>{plate.formerName}</i> on
          three scales.
        </p>
        <dl className="cc-rulebook">
          {Object.entries(plate.historicalCiphers).map(([key, cipher]) => (
            <div key={key}>
              <dt>
                {key === "ordinal"
                  ? "English ordinal"
                  : key === "aq"
                    ? "AQ"
                    : "Synx"}
              </dt>
              <dd>{cipher.steps.join(" → ")}</dd>
            </div>
          ))}
        </dl>
      </details>
      {isMesh && (
        <p className="cc-caption">
          Pitch names a position in the historical catalogue. The tape has its
          own tuning. X and ? preserve signs in place of a numerical route.
        </p>
      )}
      <p>
        {isMesh ? "Original matrix locator" : "Underlying twin"} ·{" "}
        {plate.sourceLocator}.
      </p>
      <Source href={isMesh ? matrixURL : diagramURL}>
        {isMesh ? "CCRU · Pandemonium" : "CCRU · Decimal Numogram"}
      </Source>
      <div className="cc-wells">
        {plate.zones.map((z) => (
          <button type="button" key={z} onClick={() => onOpenDiagram?.(z)}>
            Open well {z} · {regionOf(z)} ↗
          </button>
        ))}
      </div>
    </>
  );
}

function WardLeaf({ plate, codex, onSummon }) {
  const letters = calcCipher(plate.name, AQ_MAP);
  const x = codex.xenoglossia[plate.xenoglossiaIndex];
  const intercepts = codex.figures.filter(
    (f) => f.summonsPlate === plate.index,
  );
  return (
    <>
      <p className="cc-folio">Ward hand · inscription and voice</p>
      <h4 className="cc-leaf-title">{plate.name}</h4>
      <p>Previously known as {plate.formerName}.</p>
      <p className="cc-mark">
        <span>Exposure note</span>
        {negativeMarks[plate.index]}
      </p>
      <p>
        AQ gives A the value 10, B the value 11 and continues up to Z at 35.
        Digits keep their face values. The first letter gives{" "}
        {letters.breakdown[0].val}, with root{" "}
        {calcCipher(plate.name[0], AQ_MAP).root}. All the letters together give
        the address.
      </p>
      <p className="cc-equation">
        {letters.breakdown
          .map(({ ch, val }) => ch + "(" + val + ")")
          .join(" + ")}{" "}
        = {letters.total}
      </p>
      <p>
        Synx reads the same marks on the thirty-six divisors of 1260 in
        ascending order, indexed by 0–9 then A–Z. English ordinal uses A=1
        through Z=26. Each dial keeps its own total.
      </p>
      <dl className="cc-rulebook">
        {Object.entries(plate.ciphers).map(([k, v]) => (
          <div key={k}>
            <dt>{k.toUpperCase()}</dt>
            <dd>{v.steps.join(" → ")}</dd>
          </div>
        ))}
      </dl>
      <h4>Voice strip</h4>
      <p className="cc-voice" lang="und">
        {x.utterance}
      </p>
      <p>Ward translation · {x.gloss}.</p>
      <p>
        The strip uses {x.particles} from zones {x.zones.join(" and ")}. This
        specimen’s own zone particles are {plate.particles}.
      </p>
      <h4>Receiver routing</h4>
      <p>
        A registered name, former name or accession calls its plate directly.
        Axsys opens Mesh-44. For other phrases, divide the full AQ total by
        fifty. The remainder gives the plate index. The ward wires these matches
        itself.
      </p>
      {intercepts.length > 0 && (
        <div className="cc-inventory">
          {intercepts.map((f) => (
            <button
              key={f.name}
              type="button"
              onClick={() => onSummon?.(f.name)}
            >
              {f.name}
              <small>
                AQ {f.aq.total} · Synx {f.synx.total} · Ord {f.ordinal.total}
              </small>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function PlateRecord({
  plate,
  codex,
  initialLeaf,
  onOpenDiagram,
  onSummon,
  onOpenArchive,
}) {
  const leaves = ["Matrix", "Inscription", "Marginalia", "Reading room"];
  const routeReading = {
    receiver: "lens-mckinney",
    exposure: "lens-iris-long",
    thermal: "lens-de-seta",
  }[initialLeaf];
  const [leaf, setLeaf] = useState(routeReading ? "Reading room" : "Matrix");
  const [margin, setMargin] = useState(
    plate.kind === "syzygy_apex"
      ? "obj-loss-of-innocence"
      : plate.land2025Objection.id,
  );
  const [read, setRead] = useState(routeReading || plate.theoryLens.id);
  return (
    <div className="cc-record">
      <div className="cc-folio">
        <span>
          {plate.plateCode} / {plate.address}
        </span>
        <span>{plate.name}</span>
      </div>
      <Switches
        choices={leaves}
        value={leaf}
        onChange={setLeaf}
        label="Record leaves"
      />
      <div className="cc-leaf" key={leaf}>
        {leaf === "Matrix" && (
          <Historical
            plate={plate}
            codex={codex}
            onOpenDiagram={onOpenDiagram}
          />
        )}
        {leaf === "Inscription" && (
          <WardLeaf plate={plate} codex={codex} onSummon={onSummon} />
        )}
        {leaf === "Marginalia" && (
          <>
            <label className="cc-selector">
              Land · 2025 conversations
              <select
                value={margin}
                onChange={(e) => setMargin(e.target.value)}
              >
                {Object.entries(marginalia).map(([id, o]) => (
                  <option key={id} value={id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </label>
            <Margin note={marginalia[margin]} />
            <p className="cc-caption">
              I and II refer to Land’s two conversations on The Dangerous Maybe.
              These are paraphrases checked against automatic-caption study
              notes. The time marks identify passages.
            </p>
          </>
        )}
        {leaf === "Reading room" && (
          <>
            <label className="cc-selector">
              Reading slip
              <select value={read} onChange={(e) => setRead(e.target.value)}>
                {Object.entries(readings).map(([id, item]) => (
                  <option key={id} value={id}>
                    {item.place} · {item.author.split(" · ")[0]}
                  </option>
                ))}
              </select>
            </label>
            <Reading item={readings[read]} />
            {onOpenArchive && (
              <button
                type="button"
                className="cc-archive"
                onClick={onOpenArchive}
              >
                Open the process archive ↗
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
