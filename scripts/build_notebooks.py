"""Build the two coursework notebooks from the scripts used for the release."""
import ast
import json
import textwrap
from pathlib import Path

from nbclient import NotebookClient
import nbformat as nb

ROOT = Path(__file__).resolve().parents[1]
TITLE = json.loads((ROOT / "data/codex.json").read_text())["title"]
md = nb.v4.new_markdown_cell
code = nb.v4.new_code_cell


def script_cells(filename):
    """Embed actual imports and functions; leave execution under the student's control."""
    source = (ROOT / "scripts" / filename).read_text()
    tree = ast.parse(source)
    pieces = []
    for node in tree.body:
        if isinstance(node, (ast.Expr, ast.If)):
            continue
        start = min([node.lineno] + [d.lineno for d in getattr(node, "decorator_list", [])])
        body = "\n".join(source.splitlines()[start - 1:node.end_lineno])
        pieces.append(body.replace("Path(__file__).resolve().parents[1]", "Path.cwd()"))
    return code("if RUN_AGAIN:\n" + textwrap.indent("\n\n".join(pieces), "    "))


def save(filename, cells):
    book = nb.v4.new_notebook(cells=cells, metadata={
        "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"}
    })
    NotebookClient(book, timeout=120, resources={"metadata": {"path": str(ROOT)}}).execute()
    nb.validate(book)
    nb.write(book, ROOT / filename)


intro = """Open this notebook at the root of the repository. The recorded results can be inspected immediately. For a fresh run install the dependencies in the comment below, then set RUN_AGAIN to True. New outputs go into a dated directory under reruns/. The published plates and tapes stay available for comparison."""
settings = '''from datetime import datetime
from pathlib import Path
RUN_AGAIN = False
output_root = Path("reruns") / datetime.now().strftime("%Y%m%d-%H%M%S")'''
comparison = json.loads((ROOT / "process/training_comparison.json").read_text())
columns = ["Plates", "Resolution", *(f"MSE at step {s}" for s in comparison["steps"])]
table = "| " + " | ".join(columns) + " |\n|" + "---:|" * len(columns) + "\n"
for row in comparison["trials"]:
    values = [row["training_plates"], row["resolution"], *(row["held_out_mse"][str(s)] for s in comparison["steps"])]
    table += "| " + " | ".join(map(str, values)) + " |\n"
save("image-generation.ipynb", [
    md(f"# {TITLE}\n## Image generation\n\n" + intro),
    md("The final training set mixed 110 animal search results, 14 scans, 114 transformed portrait-query images and 100 optical diagrams. The production UNet trained at 64 × 64 for 3,500 updates of 32 samples, about 331.4 dataset-equivalent passes with replacement. This notebook includes the training loop, EMA checkpoint, sampler and ranking code. The PNG exports enlarge the 64-pixel samples.\n\n[Training sources](process/corpus_sources.json) · [Loss curve](process/loss_curve.png) · [All 50 exposures](process/grid_50_entities.png)"),
    md("### Corpus and resolution comparison\n\nA follow-up experiment nested 80 training plates inside a 322-plate split, holding the same 16 plates out of both. Each run used the production network architecture, batch size four, learning rate 0.0003 and seed 498. The metric is mean squared noise-prediction error on a fixed evaluation batch at each resolution. Two fixed noise draws at each resolution produced the samples beneath the table. At each checkpoint they used 32 DDIM steps. Compare the silhouettes and background noise within each row. The scores measure early denoising on one held-out split.\n\n" + table + "\n![Sampled images across training conditions](process/training_comparison.png)\n\n[Experiment script](scripts/compare_training.py) · [Measured values](process/training_comparison.json)"),
    md("### Corpus preparation\n\nTo repeat training, supply the curated PNGs in dataset_curated/train, or run scripts/build_dataset.py for a new corpus from the documented source families. The source search results can change. The 338 production source records and finished specimens travel with the repository."),
    code("# %pip install torch torchvision diffusers transformers accelerate numpy pillow matplotlib tqdm requests\n" + settings),
    md("### Train and save the EMA checkpoint\n\nThe first sampling pass produces DDIM previews. The final pass below uses the same EMA checkpoint with 1,000 DDPM steps."),
    script_cells("train_ddpm.py"), code('if RUN_AGAIN:\n    main([], output_root=output_root)'),
    md("### Sample and select\n\nThe final run generated four batches of 24 candidates. The ranking combines dark corners, central contrast and spatial gradients. The top 50 fill the register. The final check compares the first eight selected plates with the training set by pixel L2 distance. In the released comparison figure, three thumbnails are represented by source IDs. [Figure credits and links](process/figure_sources.md)."),
    script_cells("sample_best_50.py"), code("if RUN_AGAIN:\n    main(output_root=output_root)"),
    code('''from IPython.display import display, Image
from pathlib import Path
import json
evidence = (output_root if RUN_AGAIN else Path(".")) / "process"
print(json.loads((evidence / "training_stats.json").read_text()))
display(Image(filename=str(evidence / "grid_50_entities.png"), width=720))
display(Image(filename=str(evidence / "memorization_check.png"), width=720))'''),
])
save("sound-generation.ipynb", [
    md(f"# {TITLE}\n## Sound generation\n\n" + intro),
    md("Sixteen prompts move along the Gradient of Annihilation, from close recordings of breath and paper to sub-bass and feedback. The pretrained cvssp/audioldm-s-full-v2 pipeline generates each 16 kHz mono recording at its specified duration. The code normalizes the peak and fades the edges. [Recorded durations](process/audio_stats.json)"),
    code("# %pip install torch diffusers transformers accelerate numpy soundfile scipy\n" + settings),
    script_cells("generate_sounds.py"), code("if RUN_AGAIN:\n    main(output_root=output_root)"),
    code('''from IPython.display import Audio, display
import json
from pathlib import Path
catalogue = json.loads(Path("data/codex.json").read_text())
for tape in catalogue["sounds"]:
    print(tape["label"], tape["duration_s"], "seconds")
    print(tape["prompt"])
    display(Audio(filename=str((output_root if RUN_AGAIN else Path(".")) / tape["file"])))'''),
])
