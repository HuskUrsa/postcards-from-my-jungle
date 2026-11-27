import React from "react";

function Evidence({ file, label, children }) {
  return <figure>
    <figcaption><h3>{label}</h3>{children}</figcaption>
    <a href={"./process/" + file}>
      <img className="ml-img" src={"./process/" + file} alt={label} loading="lazy"/>
    </a>
  </figure>;
}

export function ProcessArchive({ codex, stats }) {
  return <div className="process-archive">
    <p>The ward holds 50 diffusion plates and 16 recordings. The source register preserves the historical names alongside the zone pairs used to compose the ward names.</p>
    <nav aria-label="Source material">
      <a href="./image-generation.ipynb" download>Image notebook</a> · <a href="./sound-generation.ipynb" download>Sound notebook</a> · <a href="./prompts/language_prompt.md">Language prompt</a> · <a href="./ATTRIBUTION.md">Asset credits</a>
    </nav>
    <Evidence file="corpus_contact_sheet.jpg" label="Training corpus">
      <p>110 nocturnal animal images, 14 medical scans, 114 thermal and CRT portraits, and 100 optical diagrams.</p>
    </Evidence>
    <Evidence file="loss_curve.png" label="Training loss">
      {stats && <p>The {stats.params_millions}M-parameter model trained on {stats.dataset_size} images for {stats.train_steps.toLocaleString("en-US")} steps. Mean loss was {stats.initial_loss_avg50} over the first 50 steps and {stats.final_loss_avg100} over the last 100.</p>}
    </Evidence>
    {stats && <details><summary>Training progression</summary>
      {stats.preview_marks.map(step => <Evidence key={step} label={"Step " + step} file={"step_" + String(step).padStart(4, "0") + ".png"}/>)}
    </details>}
    <Evidence file="sampler_comparison.png" label="Sampler comparison"><p>The upper strip uses DDIM with 100 steps. The lower strip uses DDPM with 1,000 reverse steps.</p></Evidence>
    <Evidence file="memorization_check.png" label="Nearest training images"><p>Each generated plate in the upper row sits above its closest training image by pixel distance.{stats && " The mean L2 distance was " + stats.nearest_neighbor_l2_mean + "."}</p></Evidence>
    <details><summary>Names and addresses</summary>
      <p>Each new inscription uses A = 10 through Z = 35. Its sum gives the decimal address, and reducing the value of its first letter gives the higher zone. Eaka sums to 54. E counts as 14, which reduces to 5.</p>
      <a href="./data/codex.json">Original source register</a>
    </details>
    <details><summary>Eight revisions to the Numogram</summary>
      {codex.objections.map(o => <section key={o.id}><h3>{o.title}</h3><p>{o.summary}</p><a href={o.url} target="_blank" rel="noreferrer">{o.source}</a></section>)}
    </details>
    <details><summary>Readings</summary>
      {codex.lenses.map(lens => <section key={lens.id}><h3>{lens.source}</h3><p>{lens.note}</p></section>)}
    </details>
    <details><summary>Figure index</summary><ul>
      {codex.figures.map(f => <li key={f.name}>{f.name} · AQ {f.aq.total} · Synx {f.synx.total} · {f.summonsName} ({f.summonsAddress})</li>)}
    </ul></details>
  </div>;
}
