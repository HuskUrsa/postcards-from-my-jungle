import React from "react";
import { marginalia, readings } from "./data/concordance.js";
import comparison from "../process/training_comparison.json";

function Evidence({ file, label, children }) {
  return <figure>
    <figcaption><h3>{label}</h3>{children}</figcaption>
    <a href={"./process/" + file}>
      <img className="ml-img" src={"./process/" + file} alt={label} loading="lazy"/>
    </a>
  </figure>;
}

function SourceLinks({ refs }) {
  return <ul>{refs.filter(Boolean).map(([label, url]) =>
    <li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul>;
}

export function ProcessArchive({ codex, stats }) {
  return <div className="process-archive">
    <p>Fifty exposures, sixteen tapes and sixteen utterances. The image notebook holds the training loop and the selection of 50 negatives from 96 samples. The sound notebook holds the prompt, duration and recording for each tape.</p>
    <nav aria-label="Process material">
      <a href="./image-generation.ipynb" download>Image notebook</a> · <a href="./sound-generation.ipynb" download>Sound notebook</a> · <a href="./prompts/language_prompt.md">Language prompt</a> · <a href="./ATTRIBUTION.md">Asset credits</a>
    </nav>
    <Evidence file="corpus_contact_sheet.jpg" label="Training corpus">
      <p>Twelve examples from the 338 training plates. The corpus included 110 animal search results, 14 scans, 114 portrait-query derivatives and 100 optical diagrams. A search term could lead to an unexpected subject.</p>
      <a href="./process/figure_sources.md">Photographs and credits</a> · <a href="./process/corpus_sources.json">All 338 source records</a>
    </Evidence>
    <Evidence file="loss_curve.png" label="Training loss">
      {stats && <p>The {stats.params_millions}M-parameter image model trained at 64 × 64 for {stats.train_steps.toLocaleString("en-US")} steps. The first 50 steps averaged {stats.initial_loss_avg50} training loss. The final 100 averaged {stats.final_loss_avg100}.</p>}
    </Evidence>
    {stats && <details><summary>Training progression</summary>
      {stats.preview_marks.map(step => <Evidence key={step} label={"Step " + step} file={"step_" + String(step).padStart(4, "0") + ".png"}/>)}
    </details>}
    <details><summary>Corpus size, resolution and training length</summary>
      <p>Four short runs used the same 16 held-out plates. Each row reports mean squared error on a fixed noise-prediction task after 16, 64 and 256 updates. Lower values mean closer noise predictions at that resolution. The released specimens came from the longer 3,500-step run.</p>
      <table><caption>Held-out noise prediction error</caption><thead><tr><th>Training plates</th><th>Pixels</th>{comparison.steps.map(step => <th key={step}>Step {step}</th>)}</tr></thead><tbody>
      {comparison.trials.map(row => <tr key={row.resolution+"-"+row.training_plates}><td>{row.training_plates}</td><td>{row.resolution} × {row.resolution}</td>{comparison.steps.map(step => <td key={step}>{row.held_out_mse[step]}</td>)}</tr>)}
      </tbody></table><Evidence file="training_comparison.png" label="Two samples at each checkpoint"><p>The same initial noise draws at each resolution reveal changes during training. Each image used 32 DDIM steps.</p></Evidence><a href="./process/training_comparison.json">Measured values</a>
    </details>
    <Evidence file="sampler_comparison.png" label="Sampler comparison"><p>The upper strip uses DDIM with 100 reverse steps. The lower strip uses DDPM with 1,000.</p></Evidence>
    <Evidence file="memorization_check.png" label="Eight nearest training examples"><p>The first eight selected plates sit above their nearest training records by pixel distance. Three records link to the source photograph in the credits.{stats && " The mean L2 distance across these eight was " + stats.nearest_neighbor_l2_mean + "."} A pixel comparison has limited power to detect memorization.</p><a href="./process/figure_sources.md">Find a source photograph</a></Evidence>
    <details><summary>Names and addresses</summary>
      <p>Each ward inscription uses A = 10 through Z = 35. Its sum gives the decimal address. The first letter reduces to the higher zone. Eaka sums to 54. E counts as 14, which reduces to 5.</p><a href="./data/codex.json">Source register</a>
    </details>
    <details><summary>Eight revisions to the Numogram</summary>
      {Object.values(marginalia).map(o => <section key={o.title}><h3>{o.title}</h3><p>{o.text}</p><SourceLinks refs={o.refs}/></section>)}
    </details>
    <details><summary>Reading room</summary>
      {Object.values(readings).map(item => <section key={item.title}><h3>{item.title}</h3><p>{item.author}</p><p>{item.text}</p><SourceLinks refs={[item.ref,item.secondRef]}/></section>)}
    </details>
    <details><summary>Figure index</summary><ul>
      {codex.figures.map(f => <li key={f.name}>{f.name} · AQ {f.aq.total} · Synx {f.synx.total} · {f.summonsAddress} / {codex.plates[f.summonsPlate].plateCode}</li>)}
    </ul></details>
  </div>;
}
