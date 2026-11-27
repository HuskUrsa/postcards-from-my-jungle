# Design System: `0_tø_9_i_fоrgøt_høw_tø_cøunt_⌫_pøstcаrds`

## Visual Direction

Architectural luxury darkroom built as an interactive 3D WebGL sanctuary for fifty 64×64 DDPM-1000 diffusion specimens mapped onto the canonical 10-zone CCRU Decimal Numogram. High-contrast obsidian ground, champagne gold precision hairlines, and imperial crimson ritual telemetry combine Cartier editorial restraint with a tactile spatial world.

## Color Tokens

| Token | Hex / Value | Role |
|---|---|---|
| `--void` | `#050406` | Deep obsidian canvas and WebGL fog floor |
| `--surface` | `rgba(11, 9, 13, 0.78)` | Floating translucent HUD pill chrome |
| `--surface-strong` | `rgba(12, 10, 14, 0.92)` | Editorial inspection sheet, floating dock, modals |
| `--ivory` | `#f4efe6` | Primary display and reading typography |
| `--ivory-soft` | `#cec7bc` | Secondary body prose |
| `--muted` | `#938b80` | Metadata keys and keyboard hints |
| `--gold` | `#c9a96e` | Structural accents, Syzygy crowns, Numogram currents |
| `--gold-bright` | `#e5c98f` | Active highlights, cipher totals, hover accents |
| `--crimson` | `#c82228` | Active invocation button, tethers, Axsys crash accent |
| `--ok` | `#68b884` | Strict Land 2025 AQ rule pass badge |

## Typography (Self-Hosted Variable WOFF2)

- **Display serif (`--serif`):** `Bodoni Moda` (`400..900`) for entity titles, intro title, xenoglossic utterances, and monolith crests.
- **Body grotesque (`--sans`):** `Manrope` (`300..800`) for plain-English explanations, controls, and long-form editorial notes.
- **Data monospace (`--mono`):** `JetBrains Mono` (`400..700`) with `font-variant-numeric: tabular-nums` for zone coordinates, AQ/Synx cipher traces, and ML metrics.

## Spatial Architecture & Custom GLSL Shaders

Six custom GLSL shaders run inside a Three.js `EffectComposer` pipeline (`RenderPass` -> `UnrealBloomPass` -> `OpticalPostShader` -> `OutputPass`):

1. **Abyssal Sky Dome (`SKY_FRAG`):** 3D fractional Brownian motion atmospheric haze tinted dynamically by active Numogram stratum (Warp / Torque / Plex) and audio bass.
2. **Liquid-Obsidian Ritual Floor (`FLOOR_FRAG`):** Domain-warped obsidian plane with concentric decimal compass rings, 10 radial spokes, and expanding shockwave rings triggered on click or summon.
3. **3D Relief Demon Relics (`DEMON_VERT` + `DEMON_FRAG`):** Real-time luminance-driven vertex relief displacement of all 50 DDPM specimens, perturbed sculptural normals, Fresnel champagne-crimson rim lighting, optical chromatic dispersion, and audio-reactive pulse.
4. **Obsidian Zone Monoliths (`MONOLITH_FRAG`):** Hexagonal Fresnel pillars positioned across the three canonical strata (`Warp +3.4`, `Torque +0.2`, `Plex -2.6`) with rotating metallic rings and canvas-rendered `Bodoni Moda` numeral crests.
5. **Flowing Energy Conduits (`FLOW_FRAG`):** Additive spline tubes animating the 5 Syzygy bridges, 5 primary Currents, Triangular Gates, toggleable Iron Law of Six (`2^n` loop), and unlockable Katak Convergence (`5::4 -> 1`).
6. **Optical Post Pass (`OpticalPostShader`):** Subtle chromatic edge vignette, audio peak dispersion, and Axsys diagonal time-lag tear shader (`X`×3 or `axsys` summon).

## Motion & Audio Craft

- **UI Motion (`motion/react`):** Spring-driven inspection drawer (`duration: 0.45, bounce: 0.12`), shared-element `layoutId` segmented tab indicator, reduced-motion compliance via `<MotionConfig reducedMotion="user">`, and instant zero-delay keyboard navigation (`←`/`→`, `Space`, `/`, `WASD/QE`, `O`, `G`, `L`, `X`×3).
- **Procedural Earcandy + AudioLDM (`SoundEngine.js`):** Web Audio API micro-synthesizer for zone-tuned hover chimes, AQ-scaled typing relay ticks, camera glide whoosh, and sub-bass summon gongs, layered with a live FFT analyzer driving both the 3D shader uniforms and the inspection sheet oscilloscope for all 16 pre-trained AudioLDM clips.
