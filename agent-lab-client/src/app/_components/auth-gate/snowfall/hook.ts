import { useEffect, useRef } from "react";

import type { SnowflakeModel } from "./type";

const SPRITE_SIZE = 64;
const MAX_FLAKES = 320;
/** Một bông tuyết trên mỗi ~7000 px² màn hình. */
const AREA_PER_FLAKE = 7000;

const makeFlake = (width: number, height: number, y?: number): SnowflakeModel => {
  // Bình phương để phần lớn bông tuyết ở xa — như tuyết thật nhìn qua khoảng trời.
  const depth = Math.random() ** 2;
  return {
    x: Math.random() * width,
    y: y ?? Math.random() * height,
    radius: 0.7 + depth * 3.6 + Math.random() * 0.6,
    depth,
    speed: 0.018 + depth * 0.07 + Math.random() * 0.012,
    sway: 0.006 + Math.random() * 0.018,
    swayFrequency: 0.0006 + Math.random() * 0.0012,
    phase: Math.random() * Math.PI * 2,
    opacity: 0.35 + depth * 0.55,
  };
};

/**
 * Ảnh mẫu một bông tuyết mềm: lõi đặc, viền tan dần. Theme sáng thêm quầng xanh
 * xám nhạt để tuyết trắng vẫn nổi trên nền sáng.
 */
const makeSprite = (color: string, halo: string): HTMLCanvasElement => {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const context = sprite.getContext("2d");
  if (!context) return sprite;
  const center = SPRITE_SIZE / 2;

  const haloGradient = context.createRadialGradient(
    center,
    center,
    center * 0.35,
    center,
    center,
    center,
  );
  haloGradient.addColorStop(0, halo);
  haloGradient.addColorStop(1, "transparent");
  context.fillStyle = haloGradient;
  context.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  const core = context.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    center * 0.6,
  );
  core.addColorStop(0, color);
  core.addColorStop(0.55, color);
  core.addColorStop(1, "transparent");
  context.fillStyle = core;
  context.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return sprite;
};

export const useSnowfall = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let width = 0;
    let height = 0;
    let flakes: SnowflakeModel[] = [];
    let sprite: HTMLCanvasElement | null = null;
    let spriteKey = "";
    let frame = 0;
    let last = performance.now();
    let lastRefresh = last;

    // Màu lấy từ CSS (token đổi theo theme): computed `color` / `outline-color`
    // của canvas đã là màu thật, không còn `light-dark(...)`.
    const refreshSprite = () => {
      const style = getComputedStyle(canvas);
      const key = `${style.color}|${style.outlineColor}`;
      if (key === spriteKey) return;
      spriteKey = key;
      sprite = makeSprite(style.color, style.outlineColor);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(
        MAX_FLAKES,
        Math.round((width * height) / AREA_PER_FLAKE),
      );
      flakes = flakes.slice(0, count);
      while (flakes.length < count) flakes.push(makeFlake(width, height));
    };

    const draw = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      // Gió đổi chiều chậm như gió thật, lớp gần bị đẩy mạnh hơn.
      const wind = 0.012 * Math.sin(now / 9000) + 0.006 * Math.sin(now / 2300);

      context.clearRect(0, 0, width, height);
      if (!sprite) return;
      for (const flake of flakes) {
        if (!reducedMotion) {
          flake.y += flake.speed * dt;
          flake.x +=
            (wind * (0.4 + flake.depth) +
              Math.sin(now * flake.swayFrequency + flake.phase) * flake.sway) *
            dt;
          if (flake.y - flake.radius * 3 > height) {
            Object.assign(flake, makeFlake(width, height, -flake.radius * 3));
          }
          if (flake.x < -10) flake.x = width + 10;
          if (flake.x > width + 10) flake.x = -10;
        }
        // Bông gần to và nhoè (bokeh): vẽ rộng hơn, nhạt hơn.
        const bokeh = flake.depth > 0.8 ? 1.6 : 1;
        const size = flake.radius * 3.4 * bokeh;
        context.globalAlpha = flake.opacity / bokeh;
        context.drawImage(
          sprite,
          flake.x - size / 2,
          flake.y - size / 2,
          size,
          size,
        );
      }
      context.globalAlpha = 1;
    };

    const loop = (now: number) => {
      // Mỗi giây xem theme có đổi không để đổi màu tuyết theo.
      if (now - lastRefresh > 1000) {
        lastRefresh = now;
        refreshSprite();
      }
      draw(now);
      frame = requestAnimationFrame(loop);
    };

    refreshSprite();
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    if (reducedMotion) {
      draw(performance.now());
    } else {
      frame = requestAnimationFrame(loop);
    }

    // Tab ẩn: dừng vẽ; quay lại thì tính thời gian từ lúc đó để tuyết không "nhảy".
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && !reducedMotion) {
        last = performance.now();
        frame = requestAnimationFrame(loop);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return { canvasRef };
};
