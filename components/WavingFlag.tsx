'use client';
import { useEffect, useRef } from 'react';
// پرچم ارسالی بدون هیچ تغییری در تصویر، فقط با برش‌های عمودی و جابه‌جایی موجی (مثل پارچه‌ی زیر باد) و سایه‌روشن رسم می‌شود.
export default function WavingFlag({ width = 340, src = '/images/flag.svg', strength = 1 }: { width?: number; src?: string; strength?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fw = width;
    const fh = Math.round(width / 2);
    const pad = Math.round(width * 0.06);
    const CW = fw + 12;
    const CH = fh + pad * 2 + 10;
    cv.width = CW * dpr;
    cv.height = CH * dpr;
    cv.style.width = CW + 'px';
    cv.style.height = CH + 'px';

    const off = document.createElement('canvas');
    off.width = Math.round(fw * dpr);
    off.height = Math.round(fh * dpr);
    const img = new Image();
    let raf = 0;
    let ready = false;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Fabric simulation: layered sine waves for natural cloth movement.
    function draw(t: number) {
      const c = ctx!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, CW, CH);
      if (!ready) return;

      const x0 = 10;
      const step = 2;
      const baseAmp = fh * 0.045 * strength;
      const foldEnv = (k: number) => Math.sin(k * Math.PI) * 0.5 + 0.5; // stronger folds at edges

      for (let x = 0; x < fw; x += step) {
        const k = x / fw;
        const env = foldEnv(k);
        const ph1 = k * 6.28 - t * 1.8;
        const ph2 = k * 3.14 + t * 1.2;
        const y =
          Math.sin(ph1) * baseAmp * env +
          Math.sin(ph2) * baseAmp * 0.35 * env +
          Math.sin(k * 9.42 - t * 0.9) * baseAmp * 0.15 * env;

        // Surface normal from slope: lighting model for fabric depth.
        const dy1 = Math.cos(ph1) * baseAmp * env * (6.28 / fw) +
          Math.cos(ph2) * baseAmp * 0.35 * env * (3.14 / fw) +
          Math.cos(k * 9.42 - t * 0.9) * baseAmp * 0.15 * env * (9.42 / fw);
        const slope = dy1;
        const light = Math.max(0, Math.min(1, 0.55 - slope * 0.9)); // highlights on crests, shadows in folds
        const shadow = Math.max(0, Math.min(1, 0.35 + slope * 1.1));

        c.save();
        c.beginPath();
        c.rect(x0 + x, pad + y, step + 0.8, fh);
        c.clip();
        c.drawImage(off, Math.round(x * dpr), 0, Math.round(step * dpr), off.height, x0 + x, pad + y, step + 0.8, fh);
        c.restore();

        // Highlight / shadow overlay based on surface normal.
        c.fillStyle = `rgba(255, 255, 255, ${light * 0.22})`;
        c.fillRect(x0 + x, pad + y, step + 0.8, fh * 0.45);
        c.fillStyle = `rgba(10, 20, 40, ${shadow * 0.18})`;
        c.fillRect(x0 + x, pad + y + fh * 0.45, step + 0.8, fh * 0.55);
      }

      // Subtle edge vignette for fabric depth.
      const vignette = c.createLinearGradient(0, 0, CW, 0);
      vignette.addColorStop(0, 'rgba(0, 0, 0, 0.14)');
      vignette.addColorStop(0.15, 'transparent');
      vignette.addColorStop(0.85, 'transparent');
      vignette.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
      c.fillStyle = vignette;
      c.fillRect(0, pad, CW, fh);
    }

    img.onload = () => {
      off.getContext('2d')!.drawImage(img, 0, 0, off.width, off.height);
      ready = true;
      if (reduce) draw(1);
    };
    img.src = src;

    const loop = (ms: number) => {
      draw(ms / 1000);
      raf = requestAnimationFrame(loop);
    };
    if (!reduce) raf = requestAnimationFrame(loop);
    else draw(1);
    return () => cancelAnimationFrame(raf);
  }, [width, src, strength]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label="پرچم افغانستان"
      style={{
        display: 'block',
        margin: '0 auto',
        filter: 'drop-shadow(0 20px 26px rgba(0,0,0,.42))',
        maxWidth: '100%',
        height: 'auto',
      }}
    />
  );
}
