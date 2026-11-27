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
    const listeners = new AbortController();
    const audio = player.current;
    let frame = 0;
    if (!cache.has(src)) cache.set(src, envelope(src));
    cache
      .get(src)
      .then(({ points, scale, duration }) => {
        if (listeners.signal.aborted || !ref.current || !audio) return;
        const canvas = ref.current;
        const context = canvas.getContext("2d");
        const { width, height } = canvas;
        const trace = document.createElement("canvas");
        trace.width = width;
        trace.height = height;
        const ink = trace.getContext("2d");
        ink.strokeStyle = "#665b55";
        ink.beginPath();
        ink.moveTo(0, height / 2);
        ink.lineTo(width, height / 2);
        ink.stroke();
        ink.strokeStyle = "#ceba9c";
        ink.lineWidth = 1.25;
        ink.beginPath();
        points.forEach((point, index) => {
          const x = (index * width) / (points.length - 1);
          const y = height / 2 - (point * height * 0.44) / scale;
          if (index) ink.lineTo(x, y);
          else ink.moveTo(x, y);
        });
        ink.stroke();

        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const clock = canvas.nextElementSibling;
        const matches = () => audio.dataset.src === src;
        function draw() {
          const elapsed = matches() ? audio.currentTime : 0;
          context.clearRect(0, 0, width, height);
          context.drawImage(trace, 0, 0);
          context.fillStyle = matches() && !audio.paused && !audio.ended ? "#d76459" : "#a7997d";
          context.fillRect(Math.min(width - 2, width * elapsed / duration), 2, 2, height - 4);
          const label = elapsed.toFixed(1) + " / " + duration.toFixed(1) + " s";
          if (clock.textContent !== label) clock.textContent = label;
        }
        function cancel() {
          cancelAnimationFrame(frame);
          frame = 0;
          draw();
        }
        function advance() {
          frame = 0;
          draw();
          if (matches() && !motion.matches && !audio.paused && !audio.ended && audio.readyState >= 3) {
            frame = requestAnimationFrame(advance);
          }
        }
        function refresh() {
          if (!frame) advance();
        }
        const options = { signal: listeners.signal };
        for (const event of ["playing", "timeupdate", "seeked", "loadedmetadata"]) {
          audio.addEventListener(event, refresh, options);
        }
        for (const event of ["pause", "waiting", "emptied", "ended"]) {
          audio.addEventListener(event, cancel, options);
        }
        motion.addEventListener("change", () => { cancel(); refresh(); }, options);
        refresh();
      })
      .catch((error) => {
        cache.delete(src);
        if (!listeners.signal.aborted) console.error(error);
      });
    return () => {
      listeners.abort();
      cancelAnimationFrame(frame);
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
