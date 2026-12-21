'use client';

import { useEffect, useRef } from 'react';
import { FRAG, VERT } from '../lib/light-shader';

/**
 * 首頁舞台的背景光（WebGL，沒有外部套件）。放在 position:relative 的容器裡當底。
 * 只有光，沒有物件；慢慢流動，滑鼠移動時跟著偏一點點。
 *
 * 省電：最多 30fps；捲出畫面、切到別的分頁就停；電腦跑不動會自動降解析度、最後停成靜態；
 * 系統開了「減少動態效果」只畫一張。不支援 WebGL 時看到的是 .stage-night 的 CSS 漸層。
 */
const MAX_PIXELS = 700000;

export default function LightStage() {
  const holder = useRef(null);

  useEffect(() => {
    const el = holder.current;
    if (!el) return undefined;
    const host = el.parentElement;
    const canvas = document.createElement('canvas');
    canvas.className = 'light-canvas';
    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      depth: false,
      powerPreference: 'low-power',
    });
    if (!gl) return undefined;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('LightStage', gl.getShaderInfoLog(gl.getAttachedShaders(prog)[1]));
      }
      return undefined;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {};
    for (const k of ['uRes', 'uTime', 'uMouse']) {
      u[k] = gl.getUniformLocation(prog, k);
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let live = !reduce;
    let quality = 1;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let slow = 0;
    let visible = true;
    let dead = false;
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };

    const draw = () => {
      if (dead) return;
      gl.uniform1f(u.uTime, clock);
      gl.uniform2f(u.uMouse, mouse.x, mouse.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const layout = () => {
      if (dead) return;
      const box = host.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const cap = Math.sqrt(Math.min(1, MAX_PIXELS / (box.width * box.height * dpr * dpr)));
      const k = dpr * cap * quality;
      const w = Math.round(box.width * k);
      const h = Math.round(box.height * k);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
      gl.uniform2f(u.uRes, w, h);
      draw();
    };

    const loop = (now) => {
      raf = 0;
      if (dead || !live || !visible || document.hidden) return;
      raf = requestAnimationFrame(loop);
      const dt = now - last;
      if (dt < 31) return;
      last = now;
      // 掉到 14fps 以下連續一陣子：先降解析度，再不行就停成靜態
      if (dt < 1000) {
        slow = dt > 70 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 14) {
          slow = 0;
          if (quality > 0.6) {
            quality = 0.55;
            layout();
          } else {
            live = false;
            return;
          }
        }
      }
      clock += Math.min(dt, 60) / 1000;
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      draw();
    };
    const wake = () => {
      if (live && visible && !document.hidden && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };

    el.appendChild(canvas);
    layout();
    requestAnimationFrame(() => {
      canvas.style.opacity = '1';
    });

    const ro = new ResizeObserver(layout);
    ro.observe(host);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    });
    io.observe(host);
    const onMove = (e) => {
      const b = host.getBoundingClientRect();
      mouse.tx = Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width) * 2 - 1));
      mouse.ty = Math.max(-1, Math.min(1, 1 - ((e.clientY - b.top) / b.height) * 2));
    };
    const onLost = (e) => {
      e.preventDefault();
      dead = true;
      canvas.remove();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    document.addEventListener('visibilitychange', wake);
    if (live) host.addEventListener('pointermove', onMove, { passive: true });
    wake();

    return () => {
      dead = true;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', wake);
      host.removeEventListener('pointermove', onMove);
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return <div ref={holder} className="light-stage" aria-hidden />;
}
