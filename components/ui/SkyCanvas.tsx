"use client";

import { useEffect, useRef } from "react";

interface SkyCanvasProps {
  colors: readonly [string, string, string];
  animate: boolean;
}

// Taevas on madala sagedusega gradient: pool CSS-pikslist ja 30 kaadrit sekundis näeb välja sama,
// aga GPU teeb murdosa tööst. Brauser venitab lõuendi bilineaarselt täissuurusesse.
const RENDER_SCALE = 0.5;
const MAX_PIXELS = 1280 * 800;
const FRAME_MS = 1000 / 30;
const COLOR_FADE_MS = 1400;
// Aeg käib siinusena (amplituud / periood = voolu kiirus), et müra sisend jääks väikeseks ka siis,
// kui vahekaart on päevi lahti: suured väärtused söövad hash'i täpsuse ja taevas läheks klotsi.
const FLOW_AMPLITUDE = 150;
const FLOW_PERIOD_S = 3000;

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uGlow;
uniform vec3 uMid;
uniform vec3 uDeep;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + 3.7;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
  float t = uTime;

  // Kahekordne domeeni väänamine: voolavad, üksteisest läbi liikuvad valguskeeled.
  vec2 q = vec2(fbm(p * 1.3 + vec2(0.0, t)), fbm(p * 1.3 + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(p * 1.1 + 2.2 * q + vec2(1.7, 9.2) + 0.6 * t),
                fbm(p * 1.1 + 2.2 * q + vec2(8.3, 2.8) - 0.5 * t));
  float f = fbm(p * 0.9 + 2.4 * r);

  // Sama kompositsioon mis CSS-varuvariandil: helendus üleval vasakul, keskmine toon all paremal.
  vec2 w = uv + 0.22 * (r - 0.5);
  float glow = 1.0 - smoothstep(0.0, 0.8, length((w - vec2(0.12, 0.88)) * vec2(1.0, 1.25)));
  float mid = 1.0 - smoothstep(0.05, 0.95, length(w - vec2(0.88, 0.08)));

  vec3 col = mix(uDeep, uMid, clamp(mid * (0.55 + 0.6 * f) + 0.25 * smoothstep(0.55, 0.8, f), 0.0, 1.0));
  col = mix(col, uGlow, clamp(glow * glow * (0.35 + 0.7 * f), 0.0, 0.85));
  // Dither, et tumedal gradiendil ei tekiks triipe.
  col += (hash(gl_FragCoord.xy + fract(t)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

type Rgb9 = number[];

function toRgb9(colors: readonly [string, string, string]): Rgb9 {
  return colors.flatMap((hex) => {
    const n = parseInt(hex.replace("#", ""), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  });
}

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

interface GlState {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  buffer: WebGLBuffer;
  uRes: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uGlow: WebGLUniformLocation | null;
  uMid: WebGLUniformLocation | null;
  uDeep: WebGLUniformLocation | null;
}

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function setup(canvas: HTMLCanvasElement): GlState | null {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: false,
  });
  if (!gl || gl.isContextLost()) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!vs || !fs || !program || !buffer) return null;

  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  // Üks kolmnurk, mis katab kogu ekraani.
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  return {
    gl,
    program,
    buffer,
    uRes: gl.getUniformLocation(program, "uRes"),
    uTime: gl.getUniformLocation(program, "uTime"),
    uGlow: gl.getUniformLocation(program, "uGlow"),
    uMid: gl.getUniformLocation(program, "uMid"),
    uDeep: gl.getUniformLocation(program, "uDeep"),
  };
}

// Laetakse ainult kliendis. Kui WebGL ei käivitu, jääb lõuend läbipaistvaks ja paistab CSS-varuvariant.
export default function SkyCanvas({ colors, animate }: SkyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorsRef = useRef(colors);
  const animateRef = useRef(animate);
  const kickRef = useRef<() => void>(() => {});

  useEffect(() => {
    colorsRef.current = colors;
    animateRef.current = animate;
    kickRef.current();
  }, [colors, animate]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let state = setup(canvas);
    let raf = 0;
    let lastDraw = -Infinity;
    let lastTick = performance.now();
    let clock = 0;

    let shownColors = colorsRef.current;
    let current = toRgb9(shownColors);
    let from = current;
    let to = current;
    let fadeStart = -Infinity;

    function syncColors(now: number) {
      if (colorsRef.current === shownColors) return;
      shownColors = colorsRef.current;
      from = current;
      to = toRgb9(shownColors);
      fadeStart = animateRef.current ? now : -Infinity;
    }

    function isFading(now: number) {
      return now - fadeStart < COLOR_FADE_MS;
    }

    function draw(now: number) {
      if (!state) return;
      const { gl } = state;
      const k = isFading(now) ? easeOut((now - fadeStart) / COLOR_FADE_MS) : 1;
      current = from.map((v, i) => v + (to[i] - v) * k);

      gl.uniform2f(state.uRes, canvas!.width, canvas!.height);
      gl.uniform1f(state.uTime, FLOW_AMPLITUDE * Math.sin(clock / 1000 / FLOW_PERIOD_S));
      gl.uniform3f(state.uGlow, current[0], current[1], current[2]);
      gl.uniform3f(state.uMid, current[3], current[4], current[5]);
      gl.uniform3f(state.uDeep, current[6], current[7], current[8]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      lastDraw = now;
    }

    function frame(now: number) {
      raf = 0;
      // Peidetud vahekaardil rAF seisab; tagasi tulles ei hüppa vool edasi.
      if (animateRef.current) clock += Math.min(now - lastTick, 100);
      lastTick = now;
      syncColors(now);
      if (now - lastDraw >= FRAME_MS - 1) draw(now);
      if (animateRef.current || isFading(now)) raf = requestAnimationFrame(frame);
    }

    function kick() {
      if (state && !raf) {
        lastTick = performance.now();
        lastDraw = -Infinity;
        raf = requestAnimationFrame(frame);
      }
    }
    kickRef.current = kick;

    function resize() {
      const w = canvas!.clientWidth * RENDER_SCALE;
      const h = canvas!.clientHeight * RENDER_SCALE;
      const fit = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)));
      const width = Math.max(1, Math.round(w * fit));
      const height = Math.max(1, Math.round(h * fit));
      if (canvas!.width === width && canvas!.height === height) return;
      canvas!.width = width;
      canvas!.height = height;
      if (!state) return;
      state.gl.viewport(0, 0, width, height);
      // Suuruse muutmine tühjendab lõuendi: joonista samas sammus, muidu vilgub.
      draw(performance.now());
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    function onLost(event: Event) {
      event.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
      state = null;
    }
    function onRestored() {
      state = setup(canvas!);
      if (!state) return;
      state.gl.viewport(0, 0, canvas!.width, canvas!.height);
      draw(performance.now());
      kick();
    }
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    resize();
    kick();

    return () => {
      cancelAnimationFrame(raf);
      raf = 0;
      kickRef.current = () => {};
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      if (state) {
        state.gl.deleteBuffer(state.buffer);
        state.gl.deleteProgram(state.program);
      }
      state = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="animate-sky-canvas-in absolute inset-0 h-full w-full"
      aria-hidden
    />
  );
}
