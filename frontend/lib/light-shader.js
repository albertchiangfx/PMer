/**
 * 首頁舞台的光（WebGL1，不依賴任何套件）。
 *
 * 畫面裡沒有物件、沒有形狀，只有一束彎過去的光：左上是霧藍灰，
 * 轉進銅色，最亮的地方是珍珠白。上側經過銅、棕慢慢沉進夜色，
 * 下側收得比較快、比較冷，所以不是一條線性或放射漸層。
 */
export const VERT = `
attribute vec2 a;
void main(){ gl_Position = vec4(a, 0.0, 1.0); }
`;

export const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;    // -1..1

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

/* 顏色跟著亮度走：暗 → 棕 → 銅 → 桃 → 珍珠 */
vec3 warmRamp(float w){
  vec3 c = mix(vec3(0.040, 0.053, 0.108), vec3(0.180, 0.120, 0.140), smoothstep(0.00, 0.24, w));
  c = mix(c, vec3(0.545, 0.350, 0.285), smoothstep(0.16, 0.48, w));
  c = mix(c, vec3(0.880, 0.695, 0.585), smoothstep(0.40, 0.72, w));
  return mix(c, vec3(0.975, 0.925, 0.895), smoothstep(0.62, 1.00, w));
}
vec3 coolRamp(float w){
  vec3 c = mix(vec3(0.040, 0.053, 0.108), vec3(0.120, 0.120, 0.190), smoothstep(0.00, 0.34, w));
  c = mix(c, vec3(0.455, 0.375, 0.420), smoothstep(0.26, 0.62, w));
  return mix(c, vec3(0.960, 0.865, 0.830), smoothstep(0.52, 1.00, w));
}

void main(){
  float portrait = step(uRes.x, uRes.y);
  vec2 uv = gl_FragCoord.xy / uRes;
  // 直式畫面只取光束右段，亮的地方留在最底下，文字都在暗處
  vec2 p = mix(vec2(uv.x, uv.y), vec2(uv.x * 0.70 + 0.20, uv.y * 1.35), portrait);
  p += uMouse * vec2(0.012, 0.018);
  float t = uTime * 0.11;

  // 慢慢的空間扭曲，讓等亮線彎得不規則
  p += 0.030 * vec2(sin(p.y * 4.1 + t), sin(p.x * 3.3 - t * 0.8));
  p += 0.014 * vec2(sin(p.y * 7.3 - t * 1.2), sin(p.x * 6.1 + t));

  // 光束中線：左邊高，往右彎下來，尾端微微揚起
  float x = p.x;
  float mid = 0.74 - 1.05 * smoothstep(-0.10, 0.86, x) + 0.30 * smoothstep(0.55, 1.25, x) + 0.020 * sin(t * 0.9);
  float d = p.y - mid;

  // 沿著光束的強度：左邊只剩一點霧藍，右段最亮
  float along = 0.20 + 0.90 * smoothstep(0.16, 0.74, x) - 0.26 * smoothstep(0.82, 1.15, x);

  float up = max(d, 0.0) / (0.27 + 0.16 * smoothstep(0.2, 0.8, x));
  float dn = max(-d, 0.0) / (0.20 + 0.08 * smoothstep(0.3, 0.9, x));
  float w = along * (d > 0.0 ? 1.0 / (1.0 + up * up * 1.05 + up * up * up * 0.55) : exp(-dn * dn * 1.1));

  float side = smoothstep(-0.10, 0.12, d);
  vec3 col = mix(coolRamp(w), warmRamp(w), side);

  // 左段轉成霧藍灰
  float left = 1.0 - smoothstep(0.05, 0.50, x);
  float haze = exp(-pow(abs(d) / 0.42, 2.0));
  col = mix(col, vec3(0.045, 0.058, 0.112) + vec3(0.160, 0.190, 0.285) * haze, left);

  // 右上角再沉一點，讓畫面有個最深的地方
  col *= 1.0 - 0.30 * smoothstep(0.35, 1.15, uv.x * 0.75 + uv.y * 0.65 - 0.25) * (1.0 - smoothstep(0.25, 0.7, w));

  // 細顆粒：防色帶，也像底片
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.026;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
