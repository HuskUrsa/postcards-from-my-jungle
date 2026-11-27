import React, { useEffect, useRef } from "react";
const cache = new Map();
async function envelope(src) {
  const response = await fetch(src);
  if (!response.ok) throw new Error("Cannot read tape " + src);
  const decoder = new OfflineAudioContext(1, 1, 22050);
  const audio = await decoder.decodeAudioData(await response.arrayBuffer());
  const pcm = audio.getChannelData(0),
    n = 400,
    points = [];
  for (let i = 0; i < n; i++) {
    let peak = 0;
    for (
      let j = Math.floor((i * pcm.length) / n);
      j < ((i + 1) * pcm.length) / n;
      j++
    )
      if (Math.abs(pcm[j]) > Math.abs(peak)) peak = pcm[j];
    points.push(peak);
  }
  return { points, scale: Math.max(0.12, ...points.map(Math.abs)), duration: audio.duration };
}
export function TapeTrace({ src, player }) {
  const ref = useRef(null);
  useEffect(() => {
    let closed = false;
    const listeners = new AbortController();
    if (!cache.has(src)) cache.set(src, envelope(src));
    cache
      .get(src)
      .then(({ points, scale, duration }) => {
        const draw = () => {
          if (closed) return;
          const c = ref.current,
            ctx = c.getContext("2d"),
            w = c.width,
            h = c.height;
          ctx.clearRect(0, 0, w, h);
          ctx.strokeStyle = "#665b55";
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();
          ctx.strokeStyle = "#ceba9c";
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          points.forEach((p, i) => {
            const x = (i * w) / (points.length - 1),
              y = h / 2 - (p * h * 0.44) / scale;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          });
          ctx.stroke();
          const elapsed =
            player.current?.getAttribute("data-src") === src
              ? player.current.currentTime
              : 0;
          ctx.fillStyle = "#d76459";
          ctx.fillRect((w * elapsed) / duration, 2, 2, h - 4);
          c.nextElementSibling.textContent =
            elapsed.toFixed(1) + " / " + duration.toFixed(1) + " s";

        };
        if (closed) return;
        for (const event of ["timeupdate", "seeked", "loadedmetadata", "emptied", "ended"]) {
          player.current?.addEventListener(event, draw, { signal: listeners.signal });
        }
        draw();
      })
      .catch((e) => {
        cache.delete(src);
        if (!closed) console.error(e);
      });
    return () => {
      closed = true;
      listeners.abort();
    };
  }, [src, player]);
  return (
    <div className="tape">
      <canvas
        ref={ref}
        aria-label="Waveform of the selected tape"
        width={640}
        height={54}
      />
      <span />
    </div>
  );
}
