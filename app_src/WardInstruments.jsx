import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Square,
  Rewind,
  ArrowUpRight,
} from "lucide-react";
import { TapeTrace } from "./audio/TapeTrace.jsx";
import { negativeMarks } from "./data/concordance.js";

const pad = (n) => String(n).padStart(2, "0");

export function LampHints({ actions }) {
  const steps = [
    ["look", "Move the mouse to turn", "Swipe on the right"],
    ["walk", "Walk with W A S D", "Slide your left thumb to walk"],
    [
      "inspect",
      "Aim at the lit skin. Press E to inspect.",
      "Tap the lit skin to inspect.",
    ],
  ];
  const remaining = steps.filter(([action]) => !actions.has(action));
  if (!remaining.length) return null;
  return (
    <aside className="lamp-hints" aria-label="Lamp instructions">
      {remaining.map(([action, mouse, touch]) => (
        <p key={action}>
          <span className="for-mouse">{mouse}</span>
          <span className="for-touch">{touch}</span>
        </p>
      ))}
    </aside>
  );
}

export function TapeTransport({
  plate,
  sound,
  player,
  playing,
  toggle,
  rewind,
}) {
  return (
    <div
      className={"spool-deck" + (playing ? " running" : "")}
      aria-label="Tape transport"
    >
      <div aria-hidden="true" className="spool-glass">
        <i />
        <i />
      </div>
      <div className="spool-label">
        TAPE {pad(plate.soundIndex + 1)} <span>{sound.label}</span>
      </div>
      <TapeTrace player={player} src={"./" + sound.file} />
      <div className="spool-keys">
        <button
          onClick={toggle}
          aria-label={playing ? "Stop tape" : "Play tape"}
        >
          {playing ? <Square size={13} /> : <Play size={13} />}{" "}
          {playing ? "Stop" : "Play"}
        </button>
        <button onClick={rewind} aria-label="Rewind tape">
          <Rewind size={13} /> Rewind
        </button>
      </div>
    </div>
  );
}

export function Encounter({
  plate,
  sound,
  utterance,
  player,
  playing,
  onToggle,
  onRewind,
  onAction,
  onTurn,
  fallback,
}) {
  return (
    <>
      <div className="specimen-heading">
        <span className="accession">
          {plate.plateCode}　/　ZONE {plate.address}
        </span>
        <h2 className="sheet-entity-name" id="panel-title">
          {plate.name}
        </h2>
        <p className="former-name">Previously known as {plate.formerName}</p>
        <div className="record-class">{plate.classification}</div>
      </div>
      {fallback && (
        <img
          className="fallback-original"
          src={"./" + plate.image}
          alt={negativeMarks[plate.index]}
        />
      )}
      <div className="incantation">
        <p>{utterance.utterance}</p>
        <small>
          <span className="gloss-key">Gloss</span> “{utterance.gloss}”
        </small>
      </div>
      <TapeTransport
        plate={plate}
        sound={sound}
        player={player}
        playing={playing}
        toggle={onToggle}
        rewind={onRewind}
      />
      <nav className="encounter-links" aria-label="Specimen instruments">
        <button onClick={() => onAction("exposure")}>
          Examine exposure <ArrowUpRight />
        </button>
        <button onClick={() => onAction("record")}>
          Source record <ArrowUpRight />
        </button>
        <button onClick={() => onAction("diagram")}>
          Floor diagram <ArrowUpRight />
        </button>
      </nav>
      <div className="plate-winder">
        <button aria-label="Previous plate" onClick={() => onTurn(-1)}>
          <ChevronLeft size={16} />
        </button>
        <span>{pad(plate.index + 1)} / 50</span>
        <button aria-label="Next plate" onClick={() => onTurn(1)}>
          <ChevronRight size={16} />
        </button>
        <button className="index-link" onClick={() => onAction("gallery")}>
          Index
        </button>
      </div>
    </>
  );
}

export function Exposure({ plate, utterance, playing, onTurn, onToggle, onRead }) {
  return (
    <div className="exposure-mount">
      <figure className="negative">
        <img src={"./" + plate.image} alt={negativeMarks[plate.index]} />
        <figcaption>
          {plate.plateCode}{" "}
          <span>
            {plate.address}　/　{plate.region}
          </span>
        </figcaption>
      </figure>
      <h2 id="panel-title">{plate.name}</h2>
      <p>Previously known as {plate.formerName}</p>
      <blockquote className="exposure-voice">
        <span lang="und">{utterance.utterance}</span>
        <small>{utterance.gloss}</small>
      </blockquote>
      <nav aria-label="Exposure sequence" className="exposure-transport">
        <button onClick={() => onTurn(-1)} aria-label="Previous exposure"><ChevronLeft size={16}/></button>
        <span>{pad(plate.index + 1)} / 50</span>
        <button onClick={() => onTurn(1)} aria-label="Next exposure"><ChevronRight size={16}/></button>
        <button onClick={onToggle} aria-label={playing ? "Stop tape" : "Play tape"}>
          {playing ? <Square size={12}/> : <Play size={12}/>} Tape {pad(plate.soundIndex + 1)}
        </button>
      </nav>
      <button onClick={onRead} className="underlink">
        Read the exposure notes <ArrowUpRight size={14} />
      </button>
    </div>
  );
}
