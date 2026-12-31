// Name: Lighting
// ID: lightingEngine
// Description: A heavily modified version of Gen1xLol's lighting extension.
// Originaly by: Gen1xLol
// Modified by: <scratch.mit.edu/users/The_Survivalist_/>
// License: MIT

(function(Scratch) {
    'use strict';

const VERT_SRC = `#version 300 es
precision highp float;
in  vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv        = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;

#define POINT  0
#define SPOT   1
#define AREA   2
#define RING  3
#define SEGMENT  4
#define RAY 5
#define LINE 6
#define POLYGON 7
#define POLYLINE 8
#define EXTEND 9
#define ARC 10

in  vec2 v_uv;
out vec4 o_color;

uniform vec2      u_res;
uniform vec3      u_ambient;
uniform float     u_opacity;
uniform int       u_nLights;
uniform float     u_bloomAmount;
uniform float     u_bloomRadius;
uniform float     u_bloomThreshold;
uniform float     u_contrast;
uniform float     u_colorTemp;
uniform float     u_volumetric;
uniform int       u_lightPass;
uniform int       u_lightingMode;
uniform float     u_fancylightingIntensity;
uniform float     u_fancylightingInnerBrightness;
uniform sampler2D u_lightTex;
uniform sampler2D u_polygonTex;

vec4 lt_postype(int i) { return texelFetch(u_lightTex, ivec2(0, i), 0); }
vec4 lt_col     (int i) { return texelFetch(u_lightTex, ivec2(1, i), 0); }
vec4 lt_dim     (int i) { return texelFetch(u_lightTex, ivec2(2, i), 0); }

float smoothstep3(float e0, float e1, float x) {
  float t = clamp((x - e0) / max(e1 - e0, 1e-5), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

float pointFalloff(float t) {
  if (t < 0.10) return mix(0.95, 0.80, t / 0.10);
  if (t < 0.25) return mix(0.80, 0.50, (t - 0.10) / 0.15);
  if (t < 0.45) return mix(0.50, 0.25, (t - 0.25) / 0.20);
  if (t < 0.65) return mix(0.25, 0.10, (t - 0.45) / 0.20);
  if (t < 0.85) return mix(0.10, 0.03, (t - 0.65) / 0.20);
               return mix(0.03, 0.00, (t - 0.85) / 0.15);
}

vec3 pointRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  float d = length(p - pt.xy);
  float R = pt.w;
  if (d >= R) return vec3(0.0);

  vec3  rgb    = lt_col(i).xyz;
  float outer  = pointFalloff(d / R);
  float bT     = clamp(d / (R * u_bloomRadius), 0.0, 1.0);
  float rawA   = (bT < 0.4) ? mix(0.90, 0.40, bT / 0.4) : mix(0.40, 0.00, (bT - 0.4) / 0.6);
  float bloomA = max(rawA - u_bloomThreshold, 0.0) * u_bloomAmount;

  return rgb * outer + mix(rgb, vec3(1.0), 0.5) * bloomA;
}

vec3 spotRealistic(vec2 p, int i) {
  vec4 pt   = lt_postype(i);
  vec4 col  = lt_col(i);
  vec4 dim  = lt_dim(i);
  vec2  toP = p - pt.xy;
  float d   = length(toP);
  float R   = pt.w;
  if (d >= R) return vec3(0.0);
  float arc    = dim.w;
  float soft   = max(col.w, 0.10);
  float delta  = abs(mod(atan(toP.y, toP.x) - dim.z + 3.14159265, 6.28318530) - 3.14159265);
  float softPx = max(soft * d, 1.5);
  if (delta > arc + softPx / max(d, 0.001)) return vec3(0.0);
  float edgePx = d * sin(delta - arc);
  if (edgePx > softPx) return vec3(0.0);
  float angFactor = 1.0 - smoothstep(-softPx * 0.15, softPx, edgePx);
  float axisBoost = 1.0 + 0.18 * clamp(1.0 - delta / max(arc, 0.001), 0.0, 1.0);
  float t = d / R, radial;
  if      (t < 0.08) radial = mix(1.00, 0.92, t / 0.08);
  else if (t < 0.22) radial = mix(0.92, 0.68, (t - 0.08) / 0.14);
  else if (t < 0.45) radial = mix(0.68, 0.38, (t - 0.22) / 0.23);
  else if (t < 0.70) radial = mix(0.38, 0.14, (t - 0.45) / 0.25);
  else if (t < 0.88) radial = mix(0.14, 0.04, (t - 0.70) / 0.18);
  else               radial = mix(0.04, 0.00, (t - 0.88) / 0.12);
  vec3  rgb   = col.xyz;
  float nearT = clamp(d / (R * 0.14), 0.0, 1.0);
  float hazeT = smoothstep3(arc * 0.72, arc, delta);
  float hazeA = hazeT * (1.0 - smoothstep(arc, arc + soft, delta)) * radial * 0.20;
  return rgb * (radial * angFactor * axisBoost)
       + mix(rgb, vec3(1.0), 0.55) * ((1.0 - nearT * nearT) * angFactor * 0.40)
       + rgb * hazeA;
}

float areaFalloff(float t) {
  if (t < 0.25) return mix(0.95, 0.55, t / 0.25);
  if (t < 0.55) return mix(0.55, 0.20, (t - 0.25) / 0.30);
  if (t < 0.80) return mix(0.20, 0.05, (t - 0.55) / 0.25);
               return mix(0.05, 0.00, (t - 0.80) / 0.20);
}

vec3 areaRealistic(vec2 p, int i) {
    vec4 pt  = lt_postype(i);
    vec4 col = lt_col(i);
    vec4 dim = lt_dim(i);

    float ca = cos(-dim.z), sa = sin(-dim.z);
    vec2 d = p - pt.xy;
    vec2 local = vec2(d.x * ca - d.y * sa, d.x * sa + d.y * ca);
    vec2 hd = abs(local) - vec2(dim.x * 0.5, dim.y * 0.5);
    float sdf = length(max(hd, 0.0)) + min(max(hd.x, hd.y), 0.0);
    float soft = col.w;
    float a =
        (sdf <= 0.0) ? 0.95 :
        (sdf >= soft) ? 0.0 :
        areaFalloff(sdf / soft);
    vec3 rgb = col.xyz;
    float bA =
        clamp(
            1.0 - length(local) / max(max(dim.x, dim.y) * 1.8, 1.0),
            0.0,
            1.0
        ) * 0.12;

    return rgb * a + mix(rgb, vec3(1.0), 0.3) * bA;
}


float lineFalloff(float d, float soft) {
  soft = max(soft, 0.001);
  float t = d / soft;
  float mainT = clamp(t / 1.15, 0.0, 1.0);
  float mainGlow = 1.0 - mainT * mainT * (3.0 - 2.0 * mainT);
  mainGlow = mainGlow * mainGlow;
  mainGlow *= mainGlow;
  float tail = soft * 0.11 / (d + soft * 0.55);
  tail = tail * soft / (d + soft * 1.8);
  float bloomReach = soft * (3.5 + u_bloomRadius * 4.0);
  float bT = clamp(d / bloomReach, 0.0, 1.0);
  float bloom = max((1.0 - bT) * (1.0 - bT) - u_bloomThreshold, 0.0) * u_bloomAmount * 0.12;
  return clamp(mainGlow + tail + bloom, 0.0, 1.0);
}

vec3 ringRealistic(vec2 p, int i) {
    vec4 pt = lt_postype(i);
    float radius = pt.w;
    float thickness = max(lt_dim(i).x, 0.001);
    float edge = abs(length(p - pt.xy) - radius);
    return lt_col(i).xyz * lineFalloff(edge, thickness);
}

vec3 segmentRealistic(vec2 p, int i) {
    vec2 a = lt_postype(i).xy;
    vec2 b = vec2(lt_dim(i).x, lt_dim(i).y);
    vec2 ab = b - a;
    float len2 = max(dot(ab, ab), 0.0001);
    float t = clamp(dot(p - a, ab) / len2, 0.0, 1.0);
    float d = length(p - (a + t * ab));
    return lt_col(i).xyz * lineFalloff(d, lt_postype(i).w);
}

vec3 rayRealistic(vec2 p, int i) {
    vec4 pt  = lt_postype(i);
    vec4 col = lt_col(i);
    vec4 dim = lt_dim(i);
    vec2 origin = pt.xy;
    vec2 dir = vec2(cos(dim.z), sin(dim.z));
    float t = max(dot(p - origin, dir), 0.0);
    float d = length(p - (origin + dir * t));
    return col.xyz * lineFalloff(d, pt.w);
}

vec3 lineRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  float angle = lt_dim(i).z;
  vec2 dir = vec2(cos(angle), sin(angle));
  float d = abs((p.x - pt.x) * dir.y - (p.y - pt.y) * dir.x);
  return lt_col(i).xyz * lineFalloff(d, pt.w);
}

vec2 polygonVertex(int index) {
  return texelFetch(u_polygonTex, ivec2(0, index), 0).xy;
}
vec3 polygonRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  vec4 dim = lt_dim(i);
  int start = int(dim.x);
  int count = int(dim.y);
  float minDist = 1e30;
  bool inside = false;
  for (int j = 0; j < count; j++) {
    vec2 a = polygonVertex(start + j);
    vec2 b = polygonVertex(start + ((j + 1) % count));
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
    minDist = min(minDist, length(p - (a + t * ab)));
    if ((a.y > p.y) != (b.y > p.y)) {
      float crossing = a.x + (p.y - a.y) * (b.x - a.x) / (b.y - a.y);
      if (p.x < crossing) inside = !inside;
    }
  }
  float softness = max(pt.w, 0.001);
  float intensity = inside ? 0.95 : pow(1.0 - smoothstep(0.0, softness, minDist), 2.0);
  float glow = inside ? 0.0 : (1.0 - smoothstep(softness, softness * 2.2, minDist)) * 0.03;
  return lt_col(i).xyz * (intensity + glow);
}

vec3 polylineRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  vec4 dim = lt_dim(i);
  int start = int(dim.x);
  int count = int(dim.y);
  int mode = int(dim.w + 0.5);
  float minDist = 1e30;
  if (mode == 2) {
    for (int j = 0; j + 1 < count; j += 2) {
      vec2 a = polygonVertex(start + j);
      vec2 b = polygonVertex(start + j + 1);
      vec2 ab = b - a;
      float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
      minDist = min(minDist, length(p - (a + t * ab)));
    }
  } else {
    int edgeCount = mode == 1 ? count : max(count - 1, 0);
    for (int j = 0; j < edgeCount; j++) {
      vec2 a = polygonVertex(start + j);
      vec2 b = polygonVertex(start + ((j + 1) % count));
      vec2 ab = b - a;
      float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
      minDist = min(minDist, length(p - (a + t * ab)));
    }
  }
  return lt_col(i).xyz * lineFalloff(minDist, pt.w);
}

vec3 smoothMax3(vec3 a, vec3 b, float k) {
  vec3 h = max(vec3(k) - abs(a - b), vec3(0.0)) / k;
  return max(a, b) + h * h * h * (k / 6.0);
}

vec3 extendRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  vec4 col = lt_col(i);
  vec4 dim = lt_dim(i);
  vec2 origin = pt.xy;
  vec2 dir = vec2(cos(dim.z), sin(dim.z));
  float proj = dot(p - origin, dir);
  float t = clamp(proj, -max(dim.y, 0.0), max(dim.x, 0.0));
  float d = length(p - (origin + dir * t));
  return col.xyz * lineFalloff(d, pt.w);
}

vec3 arcRealistic(vec2 p, int i) {
  vec4 pt = lt_postype(i);
  vec4 col = lt_col(i);
  vec4 dim = lt_dim(i);
  vec2 center = pt.xy;
  float radius = max(pt.w, 0.001);
  float a0 = dim.x;
  float a1 = dim.y;
  float ccw = dim.z >= 0.0 ? 1.0 : -1.0;
  float TWO_PI = 6.28318530718;
  float ang = atan(p.y - center.y, p.x - center.x);
  float from = mod(a0, TWO_PI);
  if (from < 0.0) from += TWO_PI;
  float to = mod(a1, TWO_PI);
  if (to < 0.0) to += TWO_PI;

  float span = dim.w > 1e-6 ? dim.w :
    (ccw > 0.0 ? mod(to - from + TWO_PI, TWO_PI) : mod(from - to + TWO_PI, TWO_PI));
  float rel = ccw > 0.0
    ? mod(ang - from + TWO_PI, TWO_PI)
    : mod(from - ang + TWO_PI, TWO_PI);
  float soft = max(col.w, 0.001);

  vec2 e0 = center + vec2(cos(a0), sin(a0)) * radius;
  vec2 e1 = center + vec2(cos(a1), sin(a1)) * radius;
  vec2 pc = p - center;
  float lenPC = length(pc);
  float rDist = abs(lenPC * lenPC - radius * radius) / max(lenPC + radius, 1e-3);
  float d;
  if (rel <= span + 1e-4) {
    d = rDist;
  } else {
    d = min(length(p - e0), length(p - e1));
  }
  return col.xyz * lineFalloff(d, soft);
}

vec3 evaluateLight(vec2 p, int i) {
  int lt = int(lt_postype(i).z);
  return (lt == POINT) ? pointRealistic(p, i) :
         (lt == SPOT) ? spotRealistic(p, i) :
         (lt == AREA) ? areaRealistic(p, i) :
         (lt == RING) ? ringRealistic(p, i) :
         (lt == SEGMENT) ? segmentRealistic(p, i) :
         (lt == RAY) ? rayRealistic(p, i) :
         (lt == LINE) ? lineRealistic(p, i) :
         (lt == POLYGON) ? polygonRealistic(p, i) :
         (lt == POLYLINE) ? polylineRealistic(p, i) :
         (lt == EXTEND) ? extendRealistic(p, i) :
         (lt == ARC) ? arcRealistic(p, i) :
         vec3(0.0);
}

vec3 evaluateFancyLighting(vec2 p) {
  float size = clamp(u_fancylightingIntensity, 0.0, 1.0);
  if (size <= 0.0) return vec3(0.0);
  vec3 wCol = vec3(0.0);
  float core = 0.0;
  for (int i = 0; i < u_nLights; i++) {
    vec4 pt = lt_postype(i);
    vec4 col = lt_col(i);
    vec4 dim = lt_dim(i);
    int kind = int(pt.z);
    float radius = max(abs(pt.w), 0.001);
    float dst = length(p - pt.xy);
    float mask = 1.0;
    float inner = 0.0;
    if (kind == SPOT) {
      vec2 v = p - pt.xy;
      float a = abs(mod(atan(v.y, v.x) - dim.z + 3.14159265,
                        6.28318530) - 3.14159265);
      float hArc = max(dim.w, 0.0);
      float softness = max(col.w, 0.015);
      mask = 1.0 - smoothstep(max(0.0, hArc - softness * 0.4), hArc + softness * 1.6, a);
    } else if (kind == AREA) {
      float ca = cos(-dim.z), sa = sin(-dim.z);
      vec2 dlt = p - pt.xy;
      vec2 local = vec2(dlt.x * ca - dlt.y * sa, dlt.x * sa + dlt.y * ca);
      vec2 q = abs(local) - max(dim.xy, vec2(0.0)) * 0.5;
      float sdf = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
      inner = max(-sdf, 0.0);
      dst = max(sdf, 0.0);
      radius = max(col.w * 1.6, 1.0);
    } else if (kind == RING) {
      dst = abs(length(p - pt.xy) - radius);
      radius = max(abs(dim.x), 1.0);
    } else if (kind == SEGMENT) {
      vec2 ab = dim.xy - pt.xy;
      float t = clamp(dot(p - pt.xy, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
      dst = length(p - (pt.xy + t * ab));
    } else if (kind == POLYGON) {
      int start = int(dim.x);
      int count = int(dim.y);
      float minDist = 1e30;
      bool inside = false;
      for (int j = 0; j < count; j++) {
        vec2 a = polygonVertex(start + j);
        vec2 b = polygonVertex(start + ((j + 1) % count));
        vec2 ab = b - a;
        float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
        minDist = min(minDist, length(p - (a + t * ab)));
        if ((a.y > p.y) != (b.y > p.y)) {
          float crossing = a.x + (p.y - a.y) * (b.x - a.x) / (b.y - a.y);
          if (p.x < crossing) inside = !inside;
        }
      }
      inner = inside ? minDist : 0.0;
      dst = inside ? 0.0 : minDist;
    } else if (kind == POLYLINE) {
      int start = int(dim.x);
      int count = int(dim.y);
      int mode = int(dim.w + 0.5);
      float minDist = 1e30;
      if (mode == 2) {
        for (int j = 0; j + 1 < count; j += 2) {
          vec2 a = polygonVertex(start + j);
          vec2 b = polygonVertex(start + j + 1);
          vec2 ab = b - a;
          float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
          minDist = min(minDist, length(p - (a + t * ab)));
        }
      } else {
        int edgeCount = mode == 1 ? count : max(count - 1, 0);
        for (int j = 0; j < edgeCount; j++) {
          vec2 a = polygonVertex(start + j);
          vec2 b = polygonVertex(start + ((j + 1) % count));
          vec2 ab = b - a;
          float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
          minDist = min(minDist, length(p - (a + t * ab)));
        }
      }
      dst = minDist;
    } else if (kind == LINE) {
      vec2 dir = vec2(cos(dim.z), sin(dim.z));
      float t = dot(p - pt.xy, dir);
      dst = length(p - (pt.xy + t * dir));
    } else if (kind == RAY) {
      vec2 dir = vec2(cos(dim.z), sin(dim.z));
      float t = max(dot(p - pt.xy, dir), 0.0);
      dst = length(p - (pt.xy + t * dir));
    } else if (kind == EXTEND) {
      vec2 dir = vec2(cos(dim.z), sin(dim.z));
      float proj = dot(p - pt.xy, dir);
      float t = clamp(proj, -max(dim.y, 0.0), max(dim.x, 0.0));
      dst = length(p - (pt.xy + dir * t));
    } else if (kind == ARC) {
      vec2 center = pt.xy;
      float R = max(abs(pt.w), 0.001);
      float a0 = dim.x;
      float a1 = dim.y;
      float ccw = dim.z >= 0.0 ? 1.0 : -1.0;
      float TWO_PI = 6.28318530718;
      float ang = atan(p.y - center.y, p.x - center.x);
      float from = mod(a0, TWO_PI); if (from < 0.0) from += TWO_PI;
      float to = mod(a1, TWO_PI); if (to < 0.0) to += TWO_PI;
      float span = dim.w > 1e-6 ? dim.w :
        (ccw > 0.0 ? mod(to - from + TWO_PI, TWO_PI) : mod(from - to + TWO_PI, TWO_PI));
      float rel = ccw > 0.0 ? mod(ang - from + TWO_PI, TWO_PI) : mod(from - ang + TWO_PI, TWO_PI);
      vec2 e0 = center + vec2(cos(a0), sin(a0)) * R;
      vec2 e1 = center + vec2(cos(a1), sin(a1)) * R;
      vec2 pc = p - center;
      float lenPC = length(pc);
      float rDist = abs(lenPC * lenPC - R * R) / max(lenPC + R, 1e-3);
      if (rel <= span + 1e-4) {
        dst = rDist;
      } else {
        dst = min(length(p - e0), length(p - e1));
      }
      radius = max(col.w, 1.0);
    }
    radius *= size;
    float d = max(dst, 0.0);
    float d2 = d * d;
    float r2 = radius * radius;
    float nF = r2 / (d2 + r2 * 0.45);
    float fF = radius / (d + radius * 0.65);
    float field = mask * (nF * 0.65 + fF * 0.55);
    float plateau = radius * 0.28;
    float fall = max(radius * 0.40, 1.0);
    float lCore = 1.0 - smoothstep(plateau, plateau + fall, d);

    if ((kind == AREA || kind == POLYGON) && inner > 0.0) lCore = 1.0;
    core = max(core, lCore * mask);

    float contrib = field + lCore * mask * 0.55 * u_fancylightingInnerBrightness;
    wCol += col.rgb * contrib;
  }
  vec3 add = max(wCol, vec3(0.0));
  float peak = max(max(add.r, add.g), add.b);
  if (peak > 1.0) {
    float boost = 0.35 * u_fancylightingInnerBrightness;
    add *= (1.0 + boost * (peak - 1.0)) / peak;
  }
  return clamp(add, 0.0, 1.0);
}
void main() {
  vec2 pos = vec2(v_uv.x, 1.0 - v_uv.y) * u_res;
  vec4 acc = vec4(u_ambient * u_opacity, u_opacity);
  vec3 lightSum = vec3(0.0);

  if (u_lightingMode == 1) {
    vec3 lc = evaluateFancyLighting(pos);
    lightSum = lc;
    acc.rgb += lc;
    acc.a += dot(lc, vec3(0.299, 0.587, 0.114)) * (1.0 - u_opacity);
  } else {

    for (int i = 0; i < u_nLights; i++) {
      vec3 lc = evaluateLight(pos, i);
      lightSum += lc;
      acc.rgb += lc;
      acc.a += dot(lc, vec3(0.299, 0.587, 0.114)) * (1.0 - u_opacity);
    }
  }

  if (u_lightPass == 1) {
    vec3 bright = clamp(lightSum * u_volumetric * 0.75, 0.0, 1.0);
    float alpha = max(max(bright.r, bright.g), bright.b);
    o_color = vec4(bright, alpha);
    return;
  }

  o_color = clamp(acc, 0.0, 1.0);

  o_color.rgb = clamp((o_color.rgb - 0.5) * u_contrast + 0.5, 0.0, 1.0);

  float t = u_colorTemp;
  o_color.r = clamp(o_color.r + t * 0.15, 0.0, 1.0);
  o_color.g = clamp(o_color.g + t * 0.05, 0.0, 1.0);
  o_color.b = clamp(o_color.b - t * 0.18, 0.0, 1.0);
}`;

    const WORKER_SRC = `
'use strict';

const VERT_SRC   = ${JSON.stringify(VERT_SRC)};
const FRAG_SRC   = ${JSON.stringify(FRAG_SRC)};

let gl, prog, vao, u, lightTex, polygonTex, oc;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function init(w, h) {
  oc = new OffscreenCanvas(w, h);
  gl = oc.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) throw new Error('webgl2 unavailable in worker');

  prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);

  vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  lightTex = gl.createTexture();
  polygonTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, lightTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  u = {
    res:            gl.getUniformLocation(prog, 'u_res'),
    ambient:        gl.getUniformLocation(prog, 'u_ambient'),
    opacity:        gl.getUniformLocation(prog, 'u_opacity'),
    nLights:        gl.getUniformLocation(prog, 'u_nLights'),
    bloomAmount:    gl.getUniformLocation(prog, 'u_bloomAmount'),
    bloomRadius:    gl.getUniformLocation(prog, 'u_bloomRadius'),
    bloomThreshold: gl.getUniformLocation(prog, 'u_bloomThreshold'),
    contrast:       gl.getUniformLocation(prog, 'u_contrast'),
    colorTemp:      gl.getUniformLocation(prog, 'u_colorTemp'),
    volumetric:     gl.getUniformLocation(prog, 'u_volumetric'),
    lightPass:      gl.getUniformLocation(prog, 'u_lightPass'),
      lightingMode: gl.getUniformLocation(prog, 'u_lightingMode'),
      fancylightingIntensity: gl.getUniformLocation(prog, 'u_fancylightingIntensity'),
      fancylightingInnerBrightness: gl.getUniformLocation(prog, 'u_fancylightingInnerBrightness'),
    lightTex:       gl.getUniformLocation(prog, 'u_lightTex'),
    polygonTex: gl.getUniformLocation(prog, 'u_polygonTex'),
  };

  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

function render(d) {
  if (oc.width !== d.pw || oc.height !== d.ph) {
    oc.width  = d.pw;
    oc.height = d.ph;

    gl = oc.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });

    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);

    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    lightTex = gl.createTexture();
  polygonTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, lightTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    u = {
      res:            gl.getUniformLocation(prog, 'u_res'),
      ambient:        gl.getUniformLocation(prog, 'u_ambient'),
      opacity:        gl.getUniformLocation(prog, 'u_opacity'),
      nLights:        gl.getUniformLocation(prog, 'u_nLights'),
      bloomAmount:    gl.getUniformLocation(prog, 'u_bloomAmount'),
      bloomRadius:    gl.getUniformLocation(prog, 'u_bloomRadius'),
      bloomThreshold: gl.getUniformLocation(prog, 'u_bloomThreshold'),
      contrast:       gl.getUniformLocation(prog, 'u_contrast'),
      colorTemp:      gl.getUniformLocation(prog, 'u_colorTemp'),
    volumetric:     gl.getUniformLocation(prog, 'u_volumetric'),
      lightPass:      gl.getUniformLocation(prog, 'u_lightPass'),
      lightingMode: gl.getUniformLocation(prog, 'u_lightingMode'),
      fancylightingIntensity: gl.getUniformLocation(prog, 'u_fancylightingIntensity'),
      fancylightingInnerBrightness: gl.getUniformLocation(prog, 'u_fancylightingInnerBrightness'),
      lightTex:       gl.getUniformLocation(prog, 'u_lightTex'),
    polygonTex: gl.getUniformLocation(prog, 'u_polygonTex'),
    };

    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  gl.viewport(0, 0, d.pw, d.ph);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  if (d.visible) {
    gl.useProgram(prog);
    gl.uniform2f(u.res,              d.w, d.h);
    gl.uniform3f(u.ambient,          d.ambient[0], d.ambient[1], d.ambient[2]);
    gl.uniform1f(u.opacity,          d.opacity);
    gl.uniform1i(u.nLights,          d.n);
      gl.uniform1i(u.lightingMode, d.lightingMode ? 1 : 0);
      gl.uniform1f(u.fancylightingIntensity, d.fancylightingIntensity ?? 0.45);
      gl.uniform1f(u.fancylightingInnerBrightness, d.fancylightingInnerBrightness ?? 1.0);
    gl.uniform1f(u.bloomAmount,      d.bloomAmount);
    gl.uniform1f(u.bloomRadius,      d.bloomRadius);
    gl.uniform1f(u.bloomThreshold,   d.bloomThreshold);
    gl.uniform1f(u.contrast,         d.contrast   ?? 1.0);
    gl.uniform1f(u.colorTemp,        d.colorTemp  ?? 0.0);
    gl.uniform1f(u.volumetric,       d.volumetric ?? 0.0);

    if (d.n > 0) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lightTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, d.n, 0, gl.RGBA, gl.FLOAT, d.lightBuf);
      gl.uniform1i(u.lightTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, polygonTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, d.polygonCount, 0, gl.RGBA, gl.FLOAT, d.polygonBuf);
      gl.uniform1i(u.polygonTex, 1);
    }

    gl.bindVertexArray(vao);
    gl.uniform1i(u.lightPass, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  const bitmap = oc.transferToImageBitmap();
  let lightBitmap = null;
  if (d.visible && d.volumetric > 0 && d.n > 0) {
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(u.lightPass, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    lightBitmap = oc.transferToImageBitmap();
  }
  if (lightBitmap) self.postMessage({ type: 'frame', bitmap, lightBitmap }, [bitmap, lightBitmap]);
  else self.postMessage({ type: 'frame', bitmap, lightBitmap: null }, [bitmap]);
}

self.onmessage = ({ data: msg }) => {
  if (msg.type === 'init') {
    try {
      init(msg.w, msg.h);
      self.postMessage({ type: 'ready' });
    } catch (e) {
      self.postMessage({ type: 'error', message: e.message });
    }
  } else if (msg.type === 'render') {
    render(msg);
  }
};

`;

    function buildGLState(gl) {
        const compile = (type, src) => {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
            return s;
        };

        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        const loc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        const lightTex = gl.createTexture();
        const polygonTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, lightTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        const uf = name => gl.getUniformLocation(prog, name);
        const u = {
            res: uf('u_res'),
            ambient: uf('u_ambient'),
            opacity: uf('u_opacity'),
            nLights: uf('u_nLights'),
            bloomAmount: uf('u_bloomAmount'),
            bloomRadius: uf('u_bloomRadius'),
            bloomThreshold: uf('u_bloomThreshold'),
            contrast: uf('u_contrast'),
            colorTemp: uf('u_colorTemp'),
            volumetric: uf('u_volumetric'),
            lightPass: uf('u_lightPass'),
            lightingMode: uf('u_lightingMode'),
            fancylightingIntensity: uf('u_fancylightingIntensity'),
            fancylightingInnerBrightness: uf('u_fancylightingInnerBrightness'),
            lightTex: uf('u_lightTex'),
            polygonTex: uf('u_polygonTex'),
        };

        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        return {prog, vao, u, lightTex, polygonTex};
    }

    const isPenguinMod = Scratch.extensions.isPenguinMod === true;
    const isTurboWarp = !isPenguinMod;

    const RENDER_DEFAULTS = {
        shadowOpacity: 0.85,
        bgOpacity: 1.0,
        ambient: '#333333',
        bloomAmount: 1,
        bloomRadius: 0.32,
        bloomThreshold: 0.0,
        pixelated: false,
        pixelSize: 4,
        contrast: 1.0,
        colorTemp: 0.0,
        volumetric: 0.25,
        lightingMode: false,
        fancylightingIntensity: 0.35,
        fancylightingInnerBrightness: 1.0,
        resetLightsOnStart: false,
        renderThread: 'worker',
        cameraFollow: true,
        cameraFollowName: 'default',
    };

    const vm = Scratch.vm;
    const runtime = Scratch.vm.runtime;
    const BlockType = Scratch.BlockType;
    const ArgumentType = Scratch.ArgumentType;
    const isPM = Scratch.extensions.isPenguinMod;

    function formatNumber(value) {
        if (value >= 1e6) return value.toExponential(4);
        value = Math.floor(value * 1000) / 1000;
        return value.toFixed(Math.min(1, (String(value).split('.')[1] || '').length));
    }

    function makeSpan(html) {
        const element = document.createElement('span');
        element.innerHTML = html;
        element.style.display = 'block';
        element.style.whiteSpace = 'nowrap';
        element.style.width = '100%';
        element.style.textAlign = 'center';
        return element;
    }

   class ColorValue {
        customId = 'simpleColorPicker';
        constructor(h = 0, s = 0, v = 0) {
            this.h = ((Number(h) % 360) + 360) % 360;
            this.s = Math.max(0, Math.min(Number(s), 1));
            this.v = Math.max(0, Math.min(Number(v), 1));
        }
        static fromHex(value) {
            let hex = String(value).replace(/^#/, '');
            if (hex.length === 3) {hex = hex.split('').map(character => character + character).join('')};
            if (!/^[0-9a-f]{6}$/i.test(hex)) {return new ColorValue()};
            const number = parseInt(hex, 16);
            return ColorValue.fromRGB((number >> 16) & 255, (number >> 8) & 255,number & 255);
        }
        static fromRGB(r, g, b) {
            r = Math.max(0, Math.min(Number(r) / 255, 1));
            g = Math.max(0, Math.min(Number(g) / 255, 1));
            b = Math.max(0, Math.min(Number(b) / 255, 1));
            const value = Math.max(r, g, b);
            const chroma = value - Math.min(r, g, b);
            let hue = 0;
            if (chroma !== 0) {
                if (value === r) hue = (g - b) / chroma;
                else if (value === g) hue = 2 + (b - r) / chroma;
                else hue = 4 + (r - g) / chroma}
            if (hue < 0) hue += 6;
            return new ColorValue(60 * hue, value ? chroma / value : 0, value);
        }

        toRGB() {
            const f = (n, k = (n + this.h / 60) % 6) => this.v - this.v * this.s * Math.max(Math.min(k, 4 - k, 1), 0);
            return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
        }

        toHex() {return this.toRGB() .map(channel => channel.toString(16).padStart(2, '0')) .join('');}
        toString() {return `#${this.toHex()}`}
        toMonitorContent() {return makeSpan(this.toString())}

        toReporterContent() {
            const root = document.createElement('div');
            root.style.display = 'flex';
            root.style.width = '200px';
            root.style.overflow = 'hidden';

            const details = document.createElement('div');
            details.style.display = 'flex';
            details.style.flexDirection = 'column';
            details.style.justifyContent = 'center';
            details.style.width = '100px';
            details.appendChild(makeSpan(`<b>H:</b> ${formatNumber(Math.round(this.h))}`));
            details.appendChild(makeSpan(`<b>S:</b> ${formatNumber(this.s * 100)}%`));
            details.appendChild(makeSpan(`<b>V:</b> ${formatNumber(this.v * 100)}%`));
            root.appendChild(details);

            const swatch = document.createElement('div');
            swatch.style.width = '84px';
            swatch.style.height = '84px';
            swatch.style.margin = '8px';
            swatch.style.border = '2px solid black';
            swatch.style.borderRadius = '8px';
            swatch.style.boxSizing = 'border-box';
            swatch.style.backgroundColor = this.toString();
            root.appendChild(swatch);
            return root;
        }

        toJSON() {return {hue: this.h, saturation: this.s, value: this.v}}
    }

    const Color = {
        Type: ColorValue,
        Block: {blockType: BlockType.REPORTER, disableMonitor: true, ...(isPM ? { forceOutputType: 'Color' } : {})},
        Argument: {type: ArgumentType.COLOR, defaultValue: '#ff7aab'}
    };

    if (isPM) {
        vm.simpleColorPicker = Color;
        if (typeof vm.runtime.registerSerializer === 'function') {
            vm.runtime.registerSerializer('simpleColorPicker', value => [value.h, value.s, value.v], value => new Color.Type(...value));
        }
    }

    const resolveCircular = obj => {
        const seen = new WeakSet();
        const detect = (value, parent, key) => {
            if (value && typeof value === 'object') {
                if (seen.has(value)) {
                    parent[key] = Array.isArray(value) ? '[...]' : '{...}';
                    return;
                }
                seen.add(value);
                for (const k in value) {
                    if (Object.prototype.hasOwnProperty.call(value, k)) detect(value[k], value, k);
                }
            }
        };
        detect(obj);
        return obj;
    };

    if (isPM && !runtime.pmVersion) {
        const originalVisualReport = runtime.visualReport;
        runtime.visualReport = function(...args) {
            const value = args[1];
            if (value && (value.constructor?.name === 'Object' || value.constructor?.name === 'Array')) {
                args[1] = JSON.stringify(resolveCircular(value));
            }
            return originalVisualReport.apply(this, args);
        };
    }

    const arrowURI = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNS44OTMiIGhlaWdodD0iMTUuODkzIiB2aWV3Qm94PSIwIDAgMTUuODkzIDE1Ljg5MyI+PHBhdGggZD0iTTkuMDIxIDEyLjI5NHYtMi4xMDdsLTYuODM5LS45MDVDMS4zOTggOS4xODQuODQ2IDguNDg2Ljk2MiA3LjcyN2MuMDktLjYxMi42MDMtMS4wOSAxLjIyLTEuMTY0bDYuODM5LS45MDVWMy42YzAtLjU4Ni43MzItLjg2OSAxLjE1Ni0uNDY0bDQuNTc2IDQuMzQ1YS42NDMuNjQzIDAgMCAxIDAgLjkxOGwtNC41NzYgNC4zNmMtLjQyNC40MDQtMS4xNTYuMTEtMS4xNTYtLjQ2NSIgZmlsbD0ibm9uZSIgc3Ryb2tlLW9wYWNpdHk9Ii4xNSIgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjEuNzUiLz48cGF0aCBkPSJNOS4wMjEgMTIuMjk0di0yLjEwN2wtNi44MzktLjkwNUMxLjM5OCA5LjE4NC44NDYgOC40ODYuOTYyIDcuNzI3Yy4wOS0uNjEyLjYwMy0xLjA5IDEuMjItMS4xNjRsNi44MzktLjkwNVYzLjZjMC0uNTg2LjczMi0uODY5IDEuMTU2LS40NjRsNC41NzYgNC4zNDVhLjY0My42NDMgMCAwIDEgMCAuOTE4bC00LjU3NiA0LjM2Yy0uNDI0LjQwNC0xLjE1Ni4xMS0xLjE1Ni0uNDY1IiBmaWxsPSIjZmZmIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiLz48cGF0aCBkPSJNMCAxNS44OTJWMGgxNS44OTJ2MTUuODkyeiIgZmlsbD0ibm9uZSIvPjwvc3ZnPg==";

    const genRegenReporter = (opcode, text) => ({
        opcode, text,
        blockType: Scratch.BlockType.REPORTER,
        hideFromPalette: true,
        allowDropAnywhere: true,
        canDragDuplicate: true
    });

    const genXML = blockJSON => {
        let xml = `<block type="lightingEngine_${blockJSON.opcode}">`;
        for (const [name, arg] of Object.entries(blockJSON.arguments)) {
            if (name === 'IMG') continue;
            if (arg.fillIn) {
                xml += `<value name="${name}"><shadow type="lightingEngine_${arg.fillIn}"></shadow></value>`;
            } else if (arg.type === Scratch.ArgumentType.BOOLEAN) {
                xml += `<value name="${name}"><shadow type="logic_boolean"><field name="BOOL">FALSE</field></shadow></value>`;
            } else {
                xml += `<value name="${name}"><shadow type="text"><field name="TEXT">${arg.defaultValue ?? ''}</field></shadow></value>`;
            }
        }
        xml += '</block>';
        return [blockJSON, { blockType: Scratch.BlockType.XML, xml }];
    };

    if (Scratch.gui) {
        Scratch.gui.getBlockly().then(SB => {
            if (!Scratch.extensions.isPenguinMod) {
                const regenerated = ['lightingEngine_lightFilterIndex', 'lightingEngine_lightFilterValue'];
                const original = SB.scratchBlocksUtils.isShadowArgumentReporter;
                SB.scratchBlocksUtils.isShadowArgumentReporter = function(block) {
                    if (original(block)) return true;
                    return block.isShadow() && regenerated.includes(block.type);
                };
            }
        });
    }

    function getLightingCompiler() {
        const vm = Scratch.vm;
        if (vm.exports.i_will_not_ask_for_help_when_these_break) {
            return vm.exports.i_will_not_ask_for_help_when_these_break();
        }
        if (vm.exports.JSGenerator && vm.exports.IRGenerator?.exports) {
            return { ...vm.exports, ScriptTreeGenerator: vm.exports.IRGenerator.exports.ScriptTreeGenerator };
        }
    }

    const compiler = getLightingCompiler();
    if (compiler) {
        const { JSGenerator, ScriptTreeGenerator } = compiler;
        const exp = JSGenerator.exports ? JSGenerator.exports : JSGenerator.unstable_exports;
        const UTIL = 'lightingFilterCompilerHelpers';
        let irContext;
        const createIR = (block, type, inputs) => {
            const result = { kind: 'LightingFilter.' + type };
            for (let i = 0; i < inputs.length; i += 2) {
                result[inputs[i]] = irContext.descendInputOfBlock(block, inputs[i + 1]);
            }
            return result;
        };
        const safeReturn = name => `(typeof ${name} === "undefined" ? "":${name})`;
        let currentCompiler = compiler;
        if (Scratch.vm.exports.these_broke_before_and_will_break_again) {
            currentCompiler = Scratch.vm.exports.these_broke_before_and_will_break_again();
        }
        if (!runtime.lightingFilterCompilerHelpers) {
            const originalFactory = currentCompiler.JSGenerator.prototype.createScriptFactory;
            currentCompiler.JSGenerator.prototype.createScriptFactory = function(...args) {
                this.source = 'const ' + UTIL + ' = runtime.lightingFilterCompilerHelpers;\n' + this.source;
                return originalFactory.call(this, ...args);
            };
        }
        const originalIRInput = ScriptTreeGenerator.prototype.descendInput;
        ScriptTreeGenerator.prototype.descendInput = function(block) {
            irContext = this;
            switch (block.opcode) {
                case 'lightingEngine_lightFilterIndex': return { kind: 'LightingFilter.index' };
                case 'lightingEngine_lightFilterValue': return { kind: 'LightingFilter.value' };
                case 'lightingEngine_getLightIdsWithRule':
                    return createIR(block, 'filter', ['rule', 'RULE']);
                default: return originalIRInput.call(this, block);
            }
        };
        const originalJSInput = JSGenerator.prototype.descendInput;
        JSGenerator.prototype.descendInput = function(node) {
            switch (node.kind) {
                case 'LightingFilter.index': return new exp.TypedInput(`(typeof SPobjK === \"undefined\" ? ${UTIL}.getLoopIndex() : SPobjK)`, exp.TYPE_UNKNOWN);
                case 'LightingFilter.value': return new exp.TypedInput(`(typeof SPobjV === \"undefined\" ? ${UTIL}.getLoopValue() : SPobjV)`, exp.TYPE_UNKNOWN);
                case 'LightingFilter.filter': {
                    const safeBool = this.descendInput(node.rule).asBoolean();
                    return new exp.TypedInput(`(function() {
                        function* generator() {
                            const p = ${UTIL}.getIds();
                            const result = [];
                            let SPobjK = 1;
                            for (const SPobjV of p) {
                                if (${safeBool}) result.push(SPobjV);
                                SPobjK++;
                            }
                            yield result;
                        }
                        return [...generator()][0];
                    })()`, exp.TYPE_UNKNOWN);
                }
                default: return originalJSInput.call(this, node);
            }
        };
    }

    class LightExtension {
        constructor() {
            this.lights = Object.create(null);
            runtime.lightingFilterCompilerHelpers = {
                getIds: () => Object.keys(this.lights),
                getLoopIndex: () => this._activeCompiledLightLoop?.index ?? '',
                getLoopValue: () => this._activeCompiledLightLoop?.value ?? ''
            };
            this._activeCompiledLightLoop = null;
            this.ambient = RENDER_DEFAULTS.ambient;
            this.visible = true;
            this.shadowOpacity = RENDER_DEFAULTS.shadowOpacity;
            this.bgOpacity = RENDER_DEFAULTS.bgOpacity;

            this.bloomAmount = RENDER_DEFAULTS.bloomAmount;
            this.bloomRadius = RENDER_DEFAULTS.bloomRadius;
            this.bloomThreshold = RENDER_DEFAULTS.bloomThreshold;
            this.pixelated = RENDER_DEFAULTS.pixelated;
            this.pixelSize = RENDER_DEFAULTS.pixelSize;
            this.contrast = RENDER_DEFAULTS.contrast;
            this.colorTemp = RENDER_DEFAULTS.colorTemp;
            this.volumetric = RENDER_DEFAULTS.volumetric;
            this.lightingMode = false;
            this.fancylightingIntensity = RENDER_DEFAULTS.fancylightingIntensity;
            this.fancylightingInnerBrightness = RENDER_DEFAULTS.fancylightingInnerBrightness;
            this.resetLightsOnStart = RENDER_DEFAULTS.resetLightsOnStart;
            this.renderThread = RENDER_DEFAULTS.renderThread;
            this.cameraFollow = RENDER_DEFAULTS.cameraFollow;
            this.cameraFollowName = RENDER_DEFAULTS.cameraFollowName;

            this.inclusionMode = 'Blacklist';
            this._inclusionList = [];

            this._mode = 'none';
            this._worker = null;
            this._workerReady = false;
            this._pendingRender = null;
            this._workerBusy = false;
            this._nextRender = null;
            this._displayCtx = null;
            this._lightDisplayCtx = null;
            this._lastLightBitmap = null;
            this._gl = null;
            this._glState = null;
            this._dirty = true;
            this._excludedNames = new Set();
            this._excludedTargetIds = new Set();
            this._includedTargetIds = new Set();
            this._costumeImageCache = new Map();
            this._lastGLBitmap = null;
            this._lastBitmapPw = 0;
            this._lastBitmapPh = 0;
            this._cachedPw = 0;
            this._cachedPh = 0;
            this._cachedNativeDpr = 0;

            this._uboData = null;
            this._ambientRGB = this.hexToRgb(this.ambient);

            this.canvas = document.createElement('canvas');
            this.canvas.style.cssText =
                'position:absolute;pointer-events:none;z-index:0;mix-blend-mode:multiply;display:block;clip-path:inset(0 round inherit);';

            this.lightCanvas = document.createElement('canvas');
            this.lightCanvas.style.cssText =
                'position:absolute;pointer-events:none;z-index:0;mix-blend-mode:screen;display:block;clip-path:inset(0 round inherit);';
            this.lightCanvas.style.opacity = '0';

            this._loadingOverlay = null;
            this._createLoadingOverlay(3);

            this._init();
            this.attachToStage();

            this._boundRender = this._render.bind(this);
            this._boundSyncPos = () => {

                if (!this.canvas.isConnected) {
                    this._tryAttach();
                }
                this._syncCanvasPosition();
                this._markDirty();
                this._render();
            };

            this._setupResizeObserver();

            window.addEventListener('resize', this._boundSyncPos);
            document.addEventListener('fullscreenchange', this._boundSyncPos);

            Scratch.vm.runtime.on('AFTER_EXECUTE', this._boundRender);
            Scratch.vm.runtime.on('PROJECT_START', () => {
                if (this.resetLightsOnStart) this.clearLights();
            });
            Scratch.vm.runtime.on('PROJECT_STOP_ALL', () => {
                const liveIds = new Set(Scratch.vm.runtime.targets.map(t => t.id));
                for (const id of this._excludedTargetIds) {
                    if (!liveIds.has(id)) this._excludedTargetIds.delete(id);
                }
                for (const id of this._includedTargetIds) {
                    if (!liveIds.has(id)) this._includedTargetIds.delete(id);
                }
                this._markDirty();
            });
            this._loadRenderSettings();
        }

        async openRenderSettings() {
            const ScratchBlocks = window.ScratchBlocks;
            if (!ScratchBlocks || !ScratchBlocks.customPrompt) {
                const op = parseFloat(prompt('Overlay Opacity (0-1):', this.shadowOpacity));
                if (!isNaN(op)) this.shadowOpacity = Math.max(0, Math.min(1, op));
                const amb = prompt('Ambient color (hex):', this.ambient);
                if (amb) {
                    this.ambient = amb;
                    this._ambientRGB = this.hexToRgb(amb);
                }
                this._saveRenderSettings();
                this._markDirty();
                return;
            }

            const snapshot = {
                shadowOpacity: this.shadowOpacity,
                bgOpacity: this.bgOpacity,
                ambient: this.ambient,
                bloomAmount: this.bloomAmount,
                bloomRadius: this.bloomRadius,
                bloomThreshold: this.bloomThreshold,
                pixelated: this.pixelated,
                pixelSize: this.pixelSize,
                contrast: this.contrast,
                colorTemp: this.colorTemp,
                volumetric: this.volumetric,
                    lightingMode: this.lightingMode,
                    fancylightingIntensity: this.fancylightingIntensity,
                    fancylightingInnerBrightness: this.fancylightingInnerBrightness,
                resetLightsOnStart: this.resetLightsOnStart,
                renderThread: this.renderThread,
                cameraFollow: this.cameraFollow,
                cameraFollowName: this.cameraFollowName,
                inclusionMode: this.inclusionMode,
                inclusionList: [...this._inclusionList],
            };

            let pending = {
                ...snapshot,
                inclusionList: [...snapshot.inclusionList]
            };

            const applyPending = () => {
                this.shadowOpacity = pending.shadowOpacity;
                this.bgOpacity = pending.bgOpacity;
                this.ambient = pending.ambient;
                this._ambientRGB = this.hexToRgb(pending.ambient);
                this.bloomAmount = pending.bloomAmount;
                this.bloomRadius = pending.bloomRadius;
                this.bloomThreshold = pending.bloomThreshold;
                this.pixelated = pending.pixelated;
                this.pixelSize = pending.pixelSize;
                this.contrast = pending.contrast;
                this.colorTemp = pending.colorTemp;
                this.volumetric = pending.volumetric;
                this.lightingMode = pending.lightingMode;
                this.fancylightingIntensity = pending.fancylightingIntensity;
                this.fancylightingInnerBrightness = pending.fancylightingInnerBrightness;
                this.resetLightsOnStart = pending.resetLightsOnStart;
                this.cameraFollow = pending.cameraFollow;
                this.cameraFollowName = pending.cameraFollowName;
                this.inclusionMode = pending.inclusionMode;
                this._inclusionList = [...(pending.inclusionList || [])];
                this._markDirty();
            };

            const modal = await ScratchBlocks.customPrompt({
                    title: 'Render Settings'
                }, {
                    content: {
                        width: '500px'
                    }
                },
                [{
                        name: 'Save',
                        role: 'ok',
                        callback: () => {
                            applyPending();
                            this._saveRenderSettings();
                        }
                    },
                    {
                        name: 'Cancel',
                        role: 'cancel',
                        callback: () => {
                            this.shadowOpacity = snapshot.shadowOpacity;
                            this.bgOpacity = snapshot.bgOpacity;
                            this.ambient = snapshot.ambient;
                            this._ambientRGB = this.hexToRgb(snapshot.ambient);
                            this.bloomAmount = snapshot.bloomAmount;
                            this.bloomRadius = snapshot.bloomRadius;
                            this.bloomThreshold = snapshot.bloomThreshold;
                            this.pixelated = snapshot.pixelated;
                            this.pixelSize = snapshot.pixelSize;
                            this.contrast = snapshot.contrast;
                            this.colorTemp = snapshot.colorTemp;
                            this.volumetric = snapshot.volumetric;
                            this.lightingMode = snapshot.lightingMode;
                            this.fancylightingIntensity = snapshot.fancylightingIntensity;
                            this.fancylightingInnerBrightness = snapshot.fancylightingInnerBrightness;
                            this.resetLightsOnStart = snapshot.resetLightsOnStart;
                            this.cameraFollow = snapshot.cameraFollow;
                            this.cameraFollowName = snapshot.cameraFollowName;
                            if (this.renderThread !== snapshot.renderThread) {
                                this.renderThread = snapshot.renderThread;
                                this._switchRenderThread(this.renderThread);
                            }
                            this.inclusionMode = snapshot.inclusionMode;
                            this._inclusionList = [...snapshot.inclusionList];
                            this._markDirty();
                        }
                    }
                ]
            );

            const container = document.createElement('div');
            container.style.cssText = 'display:flex;flex-direction:column;gap:12px;padding:12px 16px 20px;margin:8px;font-family:sans-serif;max-height:420px;overflow-y:auto;';

            const headerNote = document.createElement('div');
            headerNote.textContent = 'All settings are saved to your project!';
            headerNote.style.cssText = 'font-size:0.85rem;font-weight:600;color:#4a9eff;padding:6px 10px;background:rgba(74,158,255,0.1);border-radius:6px;border:1px solid rgba(74,158,255,0.3);';
            container.appendChild(headerNote);

            const makeRow = (labelText, inputEl, valueEl) => {
                const row = document.createElement('div');
                row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:4px 8px;';
                const lbl = document.createElement('label');
                lbl.textContent = labelText;
                lbl.style.cssText = 'min-width:130px;font-size:0.88rem;font-weight:600;';
                row.appendChild(lbl);
                row.appendChild(inputEl);
                if (valueEl) row.appendChild(valueEl);
                return row;
            };

            const makeSlider = (min, max, step, initVal, onChange) => {
                const sl = document.createElement('input');
                sl.type = 'range';
                sl.min = min;
                sl.max = max;
                sl.step = step;
                sl.value = initVal;
                sl.style.cssText = 'flex:1;cursor:pointer;';
                const val = document.createElement('span');
                val.style.cssText = 'width:36px;font-size:0.82rem;text-align:right;opacity:0.7;flex-shrink:0;';
                sl.addEventListener('input', () => {
                    val.textContent = onChange(sl.value);
                    applyPending();
                });
                return [sl, val];
            };

            const [shadowSlider, shadowVal] = makeSlider(0, 100, 1, Math.round(this.shadowOpacity * 100), v => {
                pending.shadowOpacity = v / 100;
                return (v / 100).toFixed(2);
            });
            shadowVal.textContent = this.shadowOpacity.toFixed(2);
            container.appendChild(makeRow('Overlay Opacity', shadowSlider, shadowVal));

            const [bgOpacitySlider, bgOpacityVal] = makeSlider(0, 100, 1, Math.round(this.bgOpacity * 100), v => {
                pending.bgOpacity = v / 100;
                return (v / 100).toFixed(2);
            });
            bgOpacityVal.textContent = this.bgOpacity.toFixed(2);
            container.appendChild(makeRow('Background Opacity', bgOpacitySlider, bgOpacityVal));

            const ambientInput = document.createElement('input');
            ambientInput.type = 'color';
            ambientInput.value = this.ambient;
            ambientInput.style.cssText = 'width:32px;height:32px;border:none;padding:0;cursor:pointer;border-radius:4px;';
            ambientInput.addEventListener('input', () => {
                pending.ambient = ambientInput.value;
                applyPending();
            });
            container.appendChild(makeRow('Ambient Color', ambientInput));

            const [bloomSlider, bloomVal] = makeSlider(0, 200, 1, Math.round(this.bloomAmount * 100), v => {
                pending.bloomAmount = v / 100;
                return (v / 100).toFixed(2);
            });
            bloomVal.textContent = this.bloomAmount.toFixed(2);
            container.appendChild(makeRow('Bloom Amount', bloomSlider, bloomVal));

            const [bloomRadiusSlider, bloomRadiusVal] = makeSlider(1, 100, 1, Math.round(this.bloomRadius * 100), v => {
                pending.bloomRadius = v / 100;
                return (v / 100).toFixed(2);
            });
            bloomRadiusVal.textContent = this.bloomRadius.toFixed(2);
            container.appendChild(makeRow('Bloom Radius', bloomRadiusSlider, bloomRadiusVal));

            const [bloomThreshSlider, bloomThreshVal] = makeSlider(0, 100, 1, Math.round(this.bloomThreshold * 100), v => {
                pending.bloomThreshold = v / 100;
                return (v / 100).toFixed(2);
            });
            bloomThreshVal.textContent = this.bloomThreshold.toFixed(2);
            container.appendChild(makeRow('Bloom Threshold', bloomThreshSlider, bloomThreshVal));

            const pixelSection = document.createElement('div');
            pixelSection.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding:12px 16px 14px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);border-radius:8px;';

            const pixelHeaderRow = document.createElement('div');
            pixelHeaderRow.style.cssText = 'display:flex;align-items:center;gap:12px;padding:2px 8px;';
            const pixelLabel = document.createElement('label');
            pixelLabel.textContent = 'Pixelated Rendering';
            pixelLabel.style.cssText = 'min-width:140px;font-size:0.88rem;font-weight:600;';
            const pixelToggle = document.createElement('input');
            pixelToggle.type = 'checkbox';
            pixelToggle.checked = this.pixelated;
            pixelToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
            pixelHeaderRow.appendChild(pixelLabel);
            pixelHeaderRow.appendChild(pixelToggle);
            pixelSection.appendChild(pixelHeaderRow);

            const pixelSizeRow = document.createElement('div');
            pixelSizeRow.style.cssText = `display:flex;align-items:center;gap:12px;padding:4px 8px;min-width:0;opacity:${this.pixelated ? 1 : 0.35};transition:opacity 0.2s;pointer-events:${this.pixelated ? 'auto' : 'none'};`;
            const pixelSizeLabel = document.createElement('label');
            pixelSizeLabel.textContent = `\u21B3 Pixel Size (${this.pixelSize}px)`;
            pixelSizeLabel.style.cssText = 'min-width:130px;font-size:0.85rem;font-weight:500;opacity:0.85;white-space:nowrap;';
            const [pixelSizeSlider] = makeSlider(1, 16, 1, this.pixelSize, v => {
                pending.pixelSize = parseInt(v, 10);
                pixelSizeLabel.textContent = `\u21B3 Pixel Size (${v}px)`;
                return v + 'px';
            });
            pixelSizeRow.appendChild(pixelSizeLabel);
            pixelSizeRow.appendChild(pixelSizeSlider);
            pixelSection.appendChild(pixelSizeRow);

            pixelToggle.addEventListener('change', () => {
                pending.pixelated = pixelToggle.checked;
                pixelSizeRow.style.opacity = pixelToggle.checked ? '1' : '0.35';
                pixelSizeRow.style.pointerEvents = pixelToggle.checked ? 'auto' : 'none';
                applyPending();
            });

            container.appendChild(pixelSection);

            const [contrastSlider, contrastVal] = makeSlider(50, 200, 1, Math.round(this.contrast * 100), v => {
                pending.contrast = v / 100;
                return (v / 100).toFixed(2);
            });
            contrastVal.textContent = this.contrast.toFixed(2);
            container.appendChild(makeRow('Contrast', contrastSlider, contrastVal));

            const [colorTempSlider, colorTempVal] = makeSlider(-100, 100, 1, Math.round(this.colorTemp * 100), v => {
                pending.colorTemp = v / 100;
                const label = v > 0 ? `+${(v/100).toFixed(2)} warm` : v < 0 ? `${(v/100).toFixed(2)} cool` : '0 (neutral)';
                return label;
            });
            colorTempVal.textContent = this.colorTemp === 0 ? '0 (neutral)' : (this.colorTemp > 0 ? `+${this.colorTemp.toFixed(2)} warm` : `${this.colorTemp.toFixed(2)} cool`);
            colorTempVal.style.minWidth = '90px';
            container.appendChild(makeRow('Color Temperature', colorTempSlider, colorTempVal));

            const [volumetricSlider, volumetricVal] = makeSlider(0, 200, 1, Math.round(this.volumetric * 100), v => {
                pending.volumetric = v / 100; return (v / 100).toFixed(2)});
                volumetricVal.textContent = this.volumetric.toFixed(2);
                container.appendChild(makeRow('Volumetric', volumetricSlider, volumetricVal));

              const fancyToggle = document.createElement('input');
              fancyToggle.type = 'checkbox';
              fancyToggle.checked = this.lightingMode;
              fancyToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
              fancyToggle.addEventListener('change', () => {
                  pending.lightingMode = fancyToggle.checked;
                  applyPending();
              });
              container.appendChild(makeRow('Fancy Lighting', fancyToggle));
              const [fancyIntensitySlider, fancyIntensityVal] = makeSlider(
                  0, 100, 1, Math.round(this.fancylightingIntensity * 100), v => {
                      pending.fancylightingIntensity = Number(v) / 100;
                      return pending.fancylightingIntensity.toFixed(2);
                  });
              fancyIntensityVal.textContent = this.fancylightingIntensity.toFixed(2);
              container.appendChild(makeRow('Fancy Lighting Intensity', fancyIntensitySlider, fancyIntensityVal));
              const [fancyInnerBrightnessSlider, fancyInnerBrightnessVal] = makeSlider(
                  0, 200, 1, Math.round(this.fancylightingInnerBrightness * 100), v => {
                      pending.fancylightingInnerBrightness = Number(v) / 100;
                      return pending.fancylightingInnerBrightness.toFixed(2);
                  });
              fancyInnerBrightnessVal.textContent = this.fancylightingInnerBrightness.toFixed(2);
              container.appendChild(makeRow('Fancy Lighting Inner Brightness', fancyInnerBrightnessSlider, fancyInnerBrightnessVal));
            const resetOnStartToggle = document.createElement('input');
            resetOnStartToggle.type = 'checkbox';
            resetOnStartToggle.checked = this.resetLightsOnStart;
            resetOnStartToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
            resetOnStartToggle.addEventListener('change', () => {
                pending.resetLightsOnStart = resetOnStartToggle.checked;
                applyPending();
            });
            container.appendChild(makeRow('Reset Lights on Start', resetOnStartToggle));

            if (isPenguinMod) {
                const cameraFollowToggle = document.createElement('input');
                cameraFollowToggle.type = 'checkbox';
                cameraFollowToggle.checked = this.cameraFollow;
                cameraFollowToggle.style.cssText = 'width:17px;height:17px;cursor:pointer;accent-color:#4a9eff;';
                cameraFollowToggle.addEventListener('change', () => {
                    pending.cameraFollow = cameraFollowToggle.checked;
                    applyPending();
                });
                container.appendChild(makeRow('Follow PM Camera', cameraFollowToggle));
            }

            const renderThreadSelect = document.createElement('select');
            renderThreadSelect.style.cssText = 'flex:1;padding:4px 8px;border-radius:4px;font-size:0.85rem;cursor:pointer;';
            ['worker', 'main'].forEach(opt => {
                const o = document.createElement('option');
                o.value = opt;
                o.textContent = opt === 'worker' ? 'Worker Thread' : 'Main Thread';
                if (this.renderThread === opt) o.selected = true;
                renderThreadSelect.appendChild(o);
            });
            renderThreadSelect.addEventListener('change', () => {
                pending.renderThread = renderThreadSelect.value;
                this.renderThread = renderThreadSelect.value;
                this._switchRenderThread(renderThreadSelect.value);
                this._saveRenderSettings();
            });
            container.appendChild(makeRow('Render Thread', renderThreadSelect));

            const inclusionSection = document.createElement('div');
            inclusionSection.style.cssText = 'display:flex;flex-direction:column;gap:10px;padding:10px 16px 14px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);border-radius:8px;';

            const inclusionHeaderRow = document.createElement('div');
            inclusionHeaderRow.style.cssText = 'display:flex;align-items:center;gap:12px;padding:2px 8px;';
            const inclusionLabel = document.createElement('label');
            inclusionLabel.textContent = 'Inclusion Mode';
            inclusionLabel.style.cssText = 'min-width:130px;font-size:0.88rem;font-weight:600;';
            const inclusionSelect = document.createElement('select');
            inclusionSelect.style.cssText = 'flex:1;padding:4px 8px;border-radius:4px;font-size:0.85rem;cursor:pointer;';
            ['Blacklist', 'Whitelist'].forEach(opt => {
                const o = document.createElement('option');
                o.value = opt;
                o.textContent = opt;
                if (this.inclusionMode === opt) o.selected = true;
                inclusionSelect.appendChild(o);
            });
            inclusionHeaderRow.appendChild(inclusionLabel);
            inclusionHeaderRow.appendChild(inclusionSelect);
            inclusionSection.appendChild(inclusionHeaderRow);

            const inclusionDesc = document.createElement('div');
            inclusionDesc.style.cssText = 'font-size:0.78rem;opacity:0.6;padding:0 8px;';
            const updateInclusionDesc = () => {
                inclusionDesc.textContent = inclusionSelect.value === 'Blacklist' ?
                    'Selected sprites will be excluded from lighting.' :
                    'Only selected sprites will receive lighting.';
            };
            updateInclusionDesc();
            inclusionSection.appendChild(inclusionDesc);

            const spriteListContainer = document.createElement('div');
            spriteListContainer.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:150px;overflow-y:auto;padding:4px 8px;';

            const allSprites = [...new Set(Scratch.vm.runtime.targets.filter(t => !t.isStage && t.isOriginal).map(t => t.sprite.name))];

            const rebuildSpriteList = () => {
                spriteListContainer.innerHTML = '';
                if (allSprites.length === 0) {
                    const empty = document.createElement('div');
                    empty.textContent = 'No sprites found.';
                    empty.style.cssText = 'font-size:0.8rem;opacity:0.5;';
                    spriteListContainer.appendChild(empty);
                    return;
                }
                allSprites.forEach(name => {
                    const row = document.createElement('label');
                    row.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:0.85rem;cursor:pointer;';
                    const cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.style.cssText = 'width:15px;height:15px;accent-color:#4a9eff;cursor:pointer;';
                    cb.checked = pending.inclusionList.includes(name);
                    cb.addEventListener('change', () => {
                        if (cb.checked) {
                            if (!pending.inclusionList.includes(name)) pending.inclusionList.push(name);
                        } else {
                            pending.inclusionList = pending.inclusionList.filter(n => n !== name);
                        }
                        applyPending();
                    });
                    const nameSpan = document.createElement('span');
                    nameSpan.textContent = name;
                    row.appendChild(cb);
                    row.appendChild(nameSpan);
                    spriteListContainer.appendChild(row);
                });
            };

            inclusionSection.appendChild(spriteListContainer);
            container.appendChild(inclusionSection);

            pending.inclusionMode = this.inclusionMode;
            pending.inclusionList = [...this._inclusionList];

            rebuildSpriteList();

            inclusionSelect.addEventListener('change', () => {
                pending.inclusionMode = inclusionSelect.value;
                updateInclusionDesc();
                applyPending();
            });

            const resetBtn = document.createElement('button');
            resetBtn.textContent = 'Reset to Defaults';
            resetBtn.style.cssText = 'align-self:flex-start;margin-top:4px;padding:7px 18px;font-size:0.82rem;cursor:pointer;border-radius:4px;';
            resetBtn.addEventListener('click', () => {
                pending = {
                    ...RENDER_DEFAULTS,
                    inclusionMode: 'Blacklist',
                    inclusionList: []
                };
                shadowSlider.value = Math.round(RENDER_DEFAULTS.shadowOpacity * 100);
                shadowVal.textContent = RENDER_DEFAULTS.shadowOpacity.toFixed(2);
                bgOpacitySlider.value = Math.round(RENDER_DEFAULTS.bgOpacity * 100);
                bgOpacityVal.textContent = RENDER_DEFAULTS.bgOpacity.toFixed(2);
                ambientInput.value = RENDER_DEFAULTS.ambient;
                bloomSlider.value = Math.round(RENDER_DEFAULTS.bloomAmount * 100);
                bloomVal.textContent = RENDER_DEFAULTS.bloomAmount.toFixed(2);
                bloomRadiusSlider.value = Math.round(RENDER_DEFAULTS.bloomRadius * 100);
                bloomRadiusVal.textContent = RENDER_DEFAULTS.bloomRadius.toFixed(2);
                bloomThreshSlider.value = Math.round(RENDER_DEFAULTS.bloomThreshold * 100);
                bloomThreshVal.textContent = RENDER_DEFAULTS.bloomThreshold.toFixed(2);
                pixelToggle.checked = RENDER_DEFAULTS.pixelated;
                pixelSizeSlider.value = RENDER_DEFAULTS.pixelSize;
                pixelSizeLabel.textContent = `\u21B3 Pixel Size (${RENDER_DEFAULTS.pixelSize}px)`;
                pixelSizeRow.style.opacity = RENDER_DEFAULTS.pixelated ? '1' : '0.35';
                pixelSizeRow.style.pointerEvents = RENDER_DEFAULTS.pixelated ? 'auto' : 'none';
                contrastSlider.value = Math.round(RENDER_DEFAULTS.contrast * 100);
                contrastVal.textContent = RENDER_DEFAULTS.contrast.toFixed(2);
                colorTempSlider.value = Math.round(RENDER_DEFAULTS.colorTemp * 100);
                colorTempVal.textContent = '0 (neutral)';
                volumetricSlider.value = Math.round(RENDER_DEFAULTS.volumetric * 100);
                volumetricVal.textContent = RENDER_DEFAULTS.volumetric.toFixed(2);
                resetOnStartToggle.checked = RENDER_DEFAULTS.resetLightsOnStart;
                  fancyToggle.checked = false;
                  fancyIntensitySlider.value = Math.round(RENDER_DEFAULTS.fancylightingIntensity * 100);
                  fancyIntensityVal.textContent = RENDER_DEFAULTS.fancylightingIntensity.toFixed(2);
                  fancyInnerBrightnessSlider.value = Math.round(RENDER_DEFAULTS.fancylightingInnerBrightness * 100);
                  fancyInnerBrightnessVal.textContent = RENDER_DEFAULTS.fancylightingInnerBrightness.toFixed(2);
                renderThreadSelect.value = RENDER_DEFAULTS.renderThread;
                if (this.renderThread !== RENDER_DEFAULTS.renderThread) {
                    this.renderThread = RENDER_DEFAULTS.renderThread;
                    this._switchRenderThread(this.renderThread);
                    this._saveRenderSettings();
                }
                inclusionSelect.value = 'Blacklist';
                updateInclusionDesc();
                rebuildSpriteList();
                applyPending();
            });
            container.appendChild(resetBtn);
            const footerNote = document.createElement('div');
            footerNote.textContent = 'This extension was built off of the lighting extension created by gen1x_loll. This current extension was made by The-Survivalist.\nScratch.mit.edu/users/The_Survivalist_/\n\n*Graph and Polygon lights are still an experimental feature and may cause heavy lag (especially when using both types at once)*';
            footerNote.style.cssText = 'font-size:0.72rem;opacity:0.5;text-align:center;margin-top:4px;white-space:pre-line;';
            container.appendChild(footerNote);
            modal.appendChild(container);
        }

        _saveRenderSettings() {
            if (isPenguinMod) return;
            try {
                const vm = Scratch.vm;
                if (!vm.runtime.extensionStorage) vm.runtime.extensionStorage = {};
                if (!vm.runtime.extensionStorage.simpleLighting) vm.runtime.extensionStorage.simpleLighting = {};
                Object.assign(vm.runtime.extensionStorage.simpleLighting, {
                    shadowOpacity: this.shadowOpacity,
                    bgOpacity: this.bgOpacity,
                    ambient: this.ambient,
                    bloomAmount: this.bloomAmount,
                    bloomRadius: this.bloomRadius,
                    bloomThreshold: this.bloomThreshold,
                    pixelated: this.pixelated,
                    pixelSize: this.pixelSize,
                    contrast: this.contrast,
                    colorTemp: this.colorTemp,
                    volumetric: this.volumetric,
                    lightingMode: this.lightingMode,
                    fancylightingIntensity: this.fancylightingIntensity,
                    fancylightingInnerBrightness: this.fancylightingInnerBrightness,
                    resetLightsOnStart: this.resetLightsOnStart,
                    renderThread: this.renderThread,
                });
            } catch (e) {}
        }

        _loadRenderSettings() {
            if (isPenguinMod) return;
            try {
                const vm = Scratch.vm;
                const s = vm.runtime.extensionStorage?.simpleLighting;
                if (!s) return;
                if (typeof s.shadowOpacity === 'number') this.shadowOpacity = s.shadowOpacity;
                if (typeof s.bgOpacity === 'number') this.bgOpacity = s.bgOpacity;
                if (typeof s.ambient === 'string') {this.ambient = s.ambient; this._ambientRGB = this.hexToRgb(s.ambient)};
                if (typeof s.bloomAmount === 'number') this.bloomAmount = s.bloomAmount;
                if (typeof s.bloomRadius === 'number') this.bloomRadius = s.bloomRadius;
                if (typeof s.bloomThreshold === 'number') this.bloomThreshold = s.bloomThreshold;
                if (typeof s.pixelated === 'boolean') this.pixelated = s.pixelated;
                if (typeof s.pixelSize === 'number') this.pixelSize = s.pixelSize;
                if (typeof s.contrast === 'number') this.contrast = s.contrast;
                if (typeof s.colorTemp === 'number') this.colorTemp = s.colorTemp;
                if (typeof s.volumetric === 'number') this.volumetric = Math.max(0, Math.min(2, s.volumetric));
                if (typeof s.lightingMode === 'boolean') this.lightingMode = s.lightingMode;
                if (typeof s.fancylightingIntensity === 'number' && Number.isFinite(s.fancylightingIntensity)) this.fancylightingIntensity = Math.max(0, Math.min(1, s.fancylightingIntensity));
                if (typeof s.fancylightingInnerBrightness === 'number' && Number.isFinite(s.fancylightingInnerBrightness)) this.fancylightingInnerBrightness = Math.max(0, Math.min(2, s.fancylightingInnerBrightness));
                if (typeof s.resetLightsOnStart === 'boolean') this.resetLightsOnStart = s.resetLightsOnStart;
                if (typeof s.renderThread === 'string' && (s.renderThread === 'worker' || s.renderThread === 'main')) {this.renderThread = s.renderThread; this._switchRenderThread(this.renderThread)};
            } catch (e) {}
        }

        serialize() {
            if (isPenguinMod) {
                return {
                    shadowOpacity: this.shadowOpacity,
                    bgOpacity: this.bgOpacity,
                    ambient: this.ambient,
                    bloomAmount: this.bloomAmount,
                    bloomRadius: this.bloomRadius,
                    bloomThreshold: this.bloomThreshold,
                    pixelated: this.pixelated,
                    pixelSize: this.pixelSize,
                    contrast: this.contrast,
                    colorTemp: this.colorTemp,
                    volumetric: this.volumetric,
                    lightingMode: this.lightingMode,
                    fancylightingIntensity: this.fancylightingIntensity,
                    fancylightingInnerBrightness: this.fancylightingInnerBrightness,
                    resetLightsOnStart: this.resetLightsOnStart,
                    renderThread: this.renderThread,
                    cameraFollow: this.cameraFollow,
                    cameraFollowName: this.cameraFollowName,
                    inclusionMode: this.inclusionMode,
                    inclusionList: [...this._inclusionList],
                };
            }
            return {};
        }

        deserialize(data) {
            if (isPenguinMod && data) {
                if (typeof data.shadowOpacity === 'number') this.shadowOpacity = data.shadowOpacity;
                if (typeof data.bgOpacity === 'number') this.bgOpacity = data.bgOpacity;
                if (typeof data.ambient === 'string') {this.ambient = data.ambient; this._ambientRGB = this.hexToRgb(data.ambient)};
                if (typeof data.bloomAmount === 'number') this.bloomAmount = data.bloomAmount;
                if (typeof data.bloomRadius === 'number') this.bloomRadius = data.bloomRadius;
                if (typeof data.bloomThreshold === 'number') this.bloomThreshold = data.bloomThreshold;
                if (typeof data.pixelated === 'boolean') this.pixelated = data.pixelated;
                if (typeof data.pixelSize === 'number') this.pixelSize = data.pixelSize;
                if (typeof data.contrast === 'number') this.contrast = data.contrast;
                if (typeof data.colorTemp === 'number') this.colorTemp = data.colorTemp;
                if (typeof data.volumetric === 'number') this.volumetric = Math.max(0, Math.min(2, data.volumetric));
                if (typeof data.lightingMode === 'boolean') this.lightingMode = data.lightingMode;
                if (typeof data.fancylightingIntensity === 'number' && Number.isFinite(data.fancylightingIntensity)) this.fancylightingIntensity = Math.max(0, Math.min(1, data.fancylightingIntensity));
                if (typeof data.fancylightingInnerBrightness === 'number' && Number.isFinite(data.fancylightingInnerBrightness)) this.fancylightingInnerBrightness = Math.max(0, Math.min(2, data.fancylightingInnerBrightness));
                if (typeof data.resetLightsOnStart === 'boolean') this.resetLightsOnStart = data.resetLightsOnStart;
                if (typeof data.renderThread === 'string' && (data.renderThread === 'worker' || data.renderThread === 'main')) {this.renderThread = data.renderThread; this._switchRenderThread(this.renderThread)};
                if (typeof data.cameraFollow === 'boolean') this.cameraFollow = data.cameraFollow;
                if (typeof data.cameraFollowName === 'string') this.cameraFollowName = data.cameraFollowName;
                if (typeof data.inclusionMode === 'string') this.inclusionMode = data.inclusionMode;
                if (Array.isArray(data.inclusionList)) this._inclusionList = data.inclusionList;
                this._markDirty();
            }
        }

        _createLoadingOverlay(totalSteps) {
            if (typeof scaffolding !== "undefined") return;
            const overlay = document.createElement('div');
            overlay.style.cssText =
                'position:absolute;pointer-events:none;z-index:1;display:flex;flex-direction:column;' +
                'align-items:center;justify-content:center;gap:10px;' +
                'background:rgba(0,0,0,0.55);clip-path:inset(0 round inherit);' +
                'font-family:sans-serif;box-sizing:border-box;';

            const label = document.createElement('div');
            label.textContent = 'CLICK TO CONTINUE\u2026';
            label.style.cssText =
                'color:#fff;font-size:13px;font-weight:600;letter-spacing:0.03em;' +
                'text-shadow:0 1px 4px rgba(0,0,0,0.8);white-space:nowrap;' +
                'text-align:center;width:100%;';

            const trackEl = document.createElement('div');
            trackEl.style.cssText =
                'width:60%;max-width:200px;min-width:80px;height:5px;' +
                'background:rgba(255,255,255,0.2);border-radius:3px;overflow:hidden;flex-shrink:0;';

            const fillEl = document.createElement('div');
            fillEl.style.cssText =
                'height:100%;width:0%;background:#4a9eff;' +
                'transition:width 0.35s cubic-bezier(0.4,0,0.2,1);';

            const statusEl = document.createElement('div');
            statusEl.style.cssText =
                'color:rgba(255,255,255,0.55);font-size:10px;letter-spacing:0.02em;' +
                'white-space:nowrap;text-align:center;width:100%;transition:opacity 0.2s ease;';

            trackEl.appendChild(fillEl);
            overlay.appendChild(label);
            overlay.appendChild(trackEl);
            overlay.appendChild(statusEl);

            this._loadingOverlay = overlay;
            this._loadingFill = fillEl;
            this._loadingStatus = statusEl;
            this._loadingSteps = 0;
            this._loadingTotalSteps = totalSteps;

            this._syncLoadingOverlay = () => {
                if (!this._loadingOverlay) return;
                const cs = this.canvas.style;
                const os = this._loadingOverlay.style;
                if (os.left !== cs.left)     os.left   = cs.left;
                if (os.top !== cs.top)       os.top    = cs.top;
                if (os.width !== cs.width)   os.width  = cs.width;
                if (os.height !== cs.height) os.height = cs.height;
            };
        }

        _stepLoadingProgress(status) {
            if (!this._loadingFill) return;
            this._loadingSteps = Math.min(this._loadingSteps + 1, this._loadingTotalSteps);
            this._loadingFill.style.width = ((this._loadingSteps / this._loadingTotalSteps) * 100) + '%';
            if (status != null && this._loadingStatus) this._loadingStatus.textContent = status;
        }

        _setLoadingStatus(text) {
            if (this._loadingStatus) this._loadingStatus.textContent = text;
        }

        _attachLoadingOverlay() {
            if (!this._loadingOverlay || this._loadingOverlay.parentElement) return;
            const parent = this.canvas.parentElement;
            if (parent) {
                parent.insertBefore(this._loadingOverlay, this.canvas.nextSibling);
                this._syncLoadingOverlay();
            }
        }

        _dismissLoadingOverlay() {
            const overlay = this._loadingOverlay;
            if (!overlay) return;
            this._loadingOverlay = null;
            this._loadingFill = null;
            this._loadingStatus = null;
            const fill = overlay.querySelector('div > div');
            if (fill) fill.style.width = '100%';
            overlay.style.transition = 'opacity 0.4s ease';
            setTimeout(() => {
                overlay.style.opacity = '0';
                setTimeout(() => { if (overlay.parentElement) overlay.parentElement.removeChild(overlay); }, 450);
            }, 250);
        }

        attachToStage() {
            this._tryAttach();
            if (!this._docObserver) {this._docObserver = new MutationObserver(() => {
                    const stageCanvas = Scratch.renderer.canvas;
                    if ((stageCanvas && stageCanvas.parentElement !== this._attachedParent) || (!this.canvas.isConnected || !this.lightCanvas.isConnected))
                    {this._tryAttach()}
                });
                this._docObserver.observe(document.body, {childList: true, subtree: true});
            }
        }

        _tryAttach() {
            const stageCanvas = Scratch.renderer.canvas
            if (!stageCanvas) {
                setTimeout(() => this._tryAttach(), 500);
                return;
            }

            const canvasParent = stageCanvas.parentElement;
            this._attachedParent = canvasParent;

            const sortLayer = () => {

                const stageEl = Scratch.renderer.canvas;
                const currentParent = (stageEl && stageEl.parentElement)
                    || document.querySelector('[class*="stage_stage_"] canvas, .sc-layers canvas.sc-canvas')?.parentElement;
                if (!currentParent) return;

                const monitorWrapper = currentParent.querySelector('[class*="monitor-wrapper_"]');
                const customOverlays = currentParent.querySelector('[class*="custom-overlays_"]');
                const scratchOverlays = currentParent.querySelector('.scratch-render-overlays');
                const targetReference = monitorWrapper || customOverlays || scratchOverlays;

                if (targetReference) {
                    if (this.canvas.nextSibling !== targetReference) {
                        currentParent.insertBefore(this.canvas, targetReference);
                    }
                    if (this.lightCanvas.parentElement !== currentParent || this.lightCanvas.previousSibling !== this.canvas) {
                        currentParent.insertBefore(this.lightCanvas, targetReference);
                    }
                } else {
                    if (this.canvas.parentElement !== currentParent) currentParent.appendChild(this.canvas);
                    if (this.lightCanvas.parentElement !== currentParent || this.lightCanvas.previousSibling !== this.canvas) {
                        currentParent.insertBefore(this.lightCanvas, this.canvas.nextSibling);
                    }
                }
            };

            sortLayer();
            this._attachLoadingOverlay();

            if (this._setupResizeObserver) this._setupResizeObserver();
            this._markDirty();
        }

        _init() {
            if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
                try {
                    const blob = new Blob([WORKER_SRC], {
                        type: 'application/javascript'
                    });
                    const url = URL.createObjectURL(blob);
                    this._worker = new Worker(url);
                    URL.revokeObjectURL(url);

                    this._displayCtx = this.canvas.getContext('2d');
                    this._displayCtx.imageSmoothingEnabled = false;
                    this._lightDisplayCtx = this.lightCanvas.getContext('2d');
                    this._lightDisplayCtx.imageSmoothingEnabled = false;

                    this._worker.onmessage = ({
                        data: msg
                    }) => {
                        if (msg.type === 'ready') {
                            this._stepLoadingProgress('Shaders compiled');
                            this._mode = 'worker';
                            this._workerReady = true;
                            if (this._pendingRender) {
                                this._workerBusy = true;
                                this._worker.postMessage(this._pendingRender);
                                this._pendingRender = null;
                            }
                        } else if (msg.type === 'frame') {
                            this._workerBusy = false;
                            const bmp = msg.bitmap;
                            if (this._lastGLBitmap) this._lastGLBitmap.close();
                            if (this._lastLightBitmap) this._lastLightBitmap.close();
                            this._lastGLBitmap = bmp;
                            this._lastLightBitmap = msg.lightBitmap || null;
                            this._lastBitmapPw = bmp.width;
                            this._lastBitmapPh = bmp.height;
                            const _bw = bmp.width,
                                _bh = bmp.height;
                            const _w = Scratch.vm.runtime.stageWidth || 480;
                            const _h = Scratch.vm.runtime.stageHeight || 360;
                            if (this.canvas.width !== _bw || this.canvas.height !== _bh) {
                                this.canvas.width = _bw;
                                this.canvas.height = _bh;
                            }
                            this._displayCtx.imageSmoothingEnabled = false;
                            this._displayCtx.clearRect(0, 0, _bw, _bh);
                            this._drawBitmapPixelated(this._displayCtx, this._lastGLBitmap, _bw, _bh);
                            this._applyCutouts(this._displayCtx, _w, _h, _bw, _bh);
                            if (this.lightCanvas.width !== _bw || this.lightCanvas.height !== _bh) {
                                this.lightCanvas.width = _bw;
                                this.lightCanvas.height = _bh;
                            }
                            this._lightDisplayCtx.clearRect(0, 0, _bw, _bh);
                            if (this._lastLightBitmap) this._drawBitmapPixelated(this._lightDisplayCtx, this._lastLightBitmap, _bw, _bh);
                            this._applyCutouts(this._lightDisplayCtx, _w, _h, _bw, _bh);
                            this.lightCanvas.style.opacity = this.volumetric > 0 ? '1' : '0';
                            this._dismissLoadingOverlay();
                            if (this._nextRender) {
                                const next = this._nextRender;
                                this._nextRender = null;
                                this._workerBusy = true;
                                this._worker.postMessage(next);
                            }
                        } else if (msg.type === 'error') {
                            this._worker.terminate();
                            this._worker = null;
                            this._displayCtx = null;
                            this._dismissLoadingOverlay();
                            this._initMainThread();
                        }
                    };

                    this._worker.onerror = (e) => {
                        this._worker = null;
                        this._displayCtx = null;
                        this._dismissLoadingOverlay();
                        this._initMainThread();
                    };

                    const w = Scratch.vm.runtime.stageWidth;
                    const h = Scratch.vm.runtime.stageHeight;
                    this._worker.postMessage({
                        type: 'init',
                        w,
                        h
                    });
                    this._stepLoadingProgress('Initialising render worker');
                    return;

                } catch (e) {
                    if (this._worker) {
                        this._worker.terminate();
                        this._worker = null;
                    }
                    this._displayCtx = null;
                }
            }

            this._initMainThread();
        }

        _initMainThread() {
            try {
                const w = Scratch.vm.runtime.stageWidth || 480;
                const h = Scratch.vm.runtime.stageHeight || 360;
                const oc = new OffscreenCanvas(w, h);
                this._stepLoadingProgress('Creating offscreen canvas');
                const gl = oc.getContext('webgl2', {
                    alpha: true,
                    premultipliedAlpha: true,
                    antialias: false,
                    depth: false,
                    stencil: false
                });
                if (!gl) throw new Error('getContext("webgl2") returned null');

                this._glOffscreen = oc;
                this._gl = gl;
                this._stepLoadingProgress('Building GL pipeline');
                this._glState = buildGLState(gl);
                this._displayCtx = this.canvas.getContext('2d');
                this._displayCtx.imageSmoothingEnabled = false;
                this._lightDisplayCtx = this.lightCanvas.getContext('2d');
                this._lightDisplayCtx.imageSmoothingEnabled = false;
                this._mode = 'main';
                this._dismissLoadingOverlay();
            } catch (e) {
                this._mode = 'none';
                this._dismissLoadingOverlay();
            }
        }

        _switchRenderThread(target) {
            if (target === 'worker' && this._mode !== 'worker') {
                if (this._gl) {
                    this._gl = null;
                    this._glState = null;
                    this._glOffscreen = null;
                }
                if (this._worker) {
                    this._worker.terminate();
                    this._worker = null;
                }
                this._workerReady = false;
                this._workerBusy = false;
                this._nextRender = null;
                this._pendingRender = null;
                this._displayCtx = null;
                this._lightDisplayCtx = null;
                this._mode = 'none';
                this._init();
            } else if (target === 'main' && this._mode !== 'main') {
                if (this._worker) {
                    this._worker.terminate();
                    this._worker = null;
                }
                this._workerReady = false;
                this._workerBusy = false;
                this._nextRender = null;
                this._pendingRender = null;
                this._displayCtx = null;
                this._lightDisplayCtx = null;
                this._mode = 'none';
                this._initMainThread();
            }
            this._markDirty();
        }

        _getSpriteMenuItems() {
            const editingTarget = Scratch.vm.editingTarget;
            const myselfName = (editingTarget && !editingTarget.isStage)
                ? editingTarget.sprite.name
                : null;
            const sprites = Scratch.vm.runtime.targets
                .filter(t => !t.isStage && t.sprite.name !== myselfName)
                .map(t => t.sprite.name);
            const items = [{ text: 'myself', value: '_myself_' }];
            for (const name of sprites) items.push({ text: name, value: name });
            return items;
        }

        _getPointTowardsMenuItems() {
            const items = [{ text: 'mouse-pointer', value: '_mouse_' }];
            const sprites = Scratch.vm.runtime.targets
                .filter(t => !t.isStage)
                .map(t => t.sprite.name);
            const seen = new Set();
            for (const name of sprites) {
                if (seen.has(name)) continue;
                seen.add(name);
                items.push({ text: name, value: name });
            }
            return items;
        }

        _resolveTarget(spriteName, util) {
            if (spriteName === '_myself_') {
                const t = (util && util.target) ? util.target : null;
                return (t && !t.isStage) ? t : null;
            }
            if (spriteName === '_mouse_') return null;
            return Scratch.vm.runtime.targets.find(
                t => !t.isStage && t.sprite.name === spriteName
            ) || null;
        }

        _resolvePointTarget(name, util) {
            const key = Scratch.Cast.toString(name);
            if (key === '_mouse_') {
                const mouse = Scratch.vm.runtime.ioDevices && Scratch.vm.runtime.ioDevices.mouse;
                if (!mouse) return null;
                return { x: mouse.getScratchX(), y: mouse.getScratchY() };
            }
            const target = this._resolveTarget(key, util);
            if (!target) return null;
            return { x: target.x, y: target.y };
        }

        _setupResizeObserver() {
            if (this._resizeObserver) this._resizeObserver.disconnect();

            const renderer = Scratch.renderer;
            const glCanvas = Scratch.renderer.canvas;
            if (!glCanvas) {
                setTimeout(() => this._setupResizeObserver(), 200);
                return;
            }

            this._resizeObserver = new ResizeObserver(() => {
                this._syncCanvasPosition();
                this._markDirty();
                this._render();
            });
            this._resizeObserver.observe(glCanvas);
        }

        _syncCanvasPosition() {
            const renderer = Scratch.renderer;
            const glCanvas = Scratch.renderer.canvas;
            if (!glCanvas) {

                if (!this._syncRetryPending) {
                    this._syncRetryPending = true;
                    setTimeout(() => {
                        this._syncRetryPending = false;
                        this._tryAttach();
                        this._syncCanvasPosition();
                        this._markDirty();
                    }, 200);
                }
                return;
            }

            const cs = this.canvas.style;

            const parent = this.canvas.parentElement;
            const glRect = glCanvas.getBoundingClientRect();
            let l, t;
            if (parent) {
                const parentRect = parent.getBoundingClientRect();
                l = (glRect.left - parentRect.left) + 'px';
                t = (glRect.top  - parentRect.top)  + 'px';
            } else {
                l = glCanvas.offsetLeft + 'px';
                t = glCanvas.offsetTop  + 'px';
            }

            const W = Math.ceil(glRect.width)  + 'px';
            const H = Math.ceil(glRect.height) + 'px';
            if (cs.left   !== l) cs.left   = l;
            if (cs.top    !== t) cs.top    = t;
            if (cs.width  !== W) cs.width  = W;
            if (cs.height !== H) cs.height = H;
            const lcs = this.lightCanvas.style;
            if (lcs.left !== l) lcs.left = l;
            if (lcs.top !== t) lcs.top = t;
            if (lcs.width !== W) lcs.width = W;
            if (lcs.height !== H) lcs.height = H;

            if (this._syncLoadingOverlay) this._syncLoadingOverlay();

            const ow = glCanvas.offsetWidth;
            const oh = glCanvas.offsetHeight;
            if (ow > 0 && oh > 0) {
                const w = Scratch.vm.runtime.stageWidth || 480;
                const h = Scratch.vm.runtime.stageHeight || 360;
                const dpr = window.devicePixelRatio || 1;
                this._cachedNativeDpr = (ow / w) * dpr;
                this._cachedPw = Math.max(1, Math.round(w * this._cachedNativeDpr));
                this._cachedPh = Math.max(1, Math.round(h * this._cachedNativeDpr));
            }
        }

        _getTarget(name) {
            return Scratch.vm.runtime.targets.find(t => !t.isStage && t.sprite.name === name) || null;
        }

        _getEffectiveExclusionSet() {
            const allTargets = Scratch.vm.runtime.targets.filter(t => !t.isStage);
            const byId = new Map();
            for (const t of allTargets) byId.set(t.id, t);

            const result = new Set();

            const inclusionSet = this.inclusionMode === 'Blacklist' ? null : new Set(this._inclusionList);
            const blacklistSet = this.inclusionMode === 'Blacklist' ? new Set(this._inclusionList) : null;

            for (const t of allTargets) {
                if (this._excludedNames.has(t.sprite.name)) {
                    result.add(t);
                }
                if (this.inclusionMode === 'Blacklist') {
                    if (blacklistSet.has(t.sprite.name)) result.add(t);
                } else {
                    if (!inclusionSet.has(t.sprite.name)) result.add(t);
                }
            }

            for (const id of this._excludedTargetIds) {
                const t = byId.get(id);
                if (t) result.add(t);
            }

            for (const id of this._includedTargetIds) {
                const t = byId.get(id);
                if (t) result.delete(t);
            }

            return result;
        }

        _applyCutouts(ctx, w, h, pw, ph, precomputedExclusions) {
            const effectiveExclusions = precomputedExclusions || this._getEffectiveExclusionSet();
            if (effectiveExclusions.size === 0) return;
            const renderer = Scratch.renderer;
            if (!renderer || typeof renderer.extractDrawableScreenSpace !== 'function') return;

            const glCanvas = Scratch.renderer.canvas;
            if (!glCanvas) return;

            const scaleX = pw / glCanvas.offsetWidth;
            const scaleY = ph / glCanvas.offsetHeight;

            const allTargets = Scratch.vm.runtime.targets.filter(t => !t.isStage);

            const drawList = renderer._drawList;
            const drawOrder = drawList
                ? new Map(drawList.map((id, idx) => [id, idx]))
                : null;

            const getLayerIndex = t =>
                drawOrder && t.drawableID != null
                    ? (drawOrder.get(t.drawableID) ?? -1)
                    : -1;

            const sortedExclusions = [...effectiveExclusions].sort(
                (a, b) => getLayerIndex(a) - getLayerIndex(b)
            );

            const extractionCache = new Map();
            const extractSprite = target => {
                if (!target || !target.visible || target.drawableID == null) return null;
                if (extractionCache.has(target.drawableID)) return extractionCache.get(target.drawableID);
                let result = null;
                try {
                    const extracted = renderer.extractDrawableScreenSpace(target.drawableID);
                    if (extracted) {
                        const imageData = extracted.imageData || extracted.data;
                        if (imageData && imageData.width > 0 && imageData.height > 0) {
                            const { x, y, width, height } = extracted;
                            if (width > 0 && height > 0) {
                                const iw = imageData.width;
                                const ih = imageData.height;
                                const raw = imageData.data;
                                const straight = new Uint8ClampedArray(raw.length);
                                for (let i = 0; i < raw.length; i += 4) {
                                    const a = raw[i + 3];
                                    if (a === 0) continue;
                                    const inv = 255 / a;
                                    straight[i]     = Math.min(255, raw[i]     * inv);
                                    straight[i + 1] = Math.min(255, raw[i + 1] * inv);
                                    straight[i + 2] = Math.min(255, raw[i + 2] * inv);
                                    straight[i + 3] = a;
                                }
                                const src = new OffscreenCanvas(iw, ih);
                                src.getContext('2d').putImageData(new ImageData(straight, iw, ih), 0, 0);
                                result = { src, x: x * scaleX, y: y * scaleY, w: width * scaleX, h: height * scaleY, layerIdx: getLayerIndex(target) };
                            }
                        }
                    }
                } catch (e) { result = null; }
                extractionCache.set(target.drawableID, result);
                return result;
            };

            const minExclusionLayerIdx = sortedExclusions.reduce(
                (min, t) => Math.min(min, getLayerIndex(t)), Infinity
            );
            const aboveCandidates = allTargets.filter(t =>
                t.visible &&
                t.drawableID != null &&
                !effectiveExclusions.has(t) &&
                getLayerIndex(t) > minExclusionLayerIdx
            );

            for (const target of sortedExclusions) {
                const sprite = extractSprite(target);
                if (!sprite) continue;

                const maskCanvas = new OffscreenCanvas(pw, ph);
                const maskCtx = maskCanvas.getContext('2d');

                maskCtx.drawImage(sprite.src, sprite.x, sprite.y, sprite.w, sprite.h);

                const aboveTargets = aboveCandidates.filter(t => getLayerIndex(t) > sprite.layerIdx);

                if (aboveTargets.length > 0) {
                    maskCtx.globalCompositeOperation = 'destination-out';
                    for (const above of aboveTargets) {
                        const aboveSprite = extractSprite(above);
                        if (!aboveSprite) continue;
                        maskCtx.drawImage(aboveSprite.src, aboveSprite.x, aboveSprite.y, aboveSprite.w, aboveSprite.h);
                    }
                }

                ctx.save();
                ctx.globalCompositeOperation = 'destination-out';
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(maskCanvas, 0, 0);
                ctx.restore();
            }
        }

        _drawBitmapPixelated(ctx, bitmap, pw, ph) {
            if (!this.pixelated) {
                ctx.drawImage(bitmap, 0, 0);
                return;
            }
            const scale = this._cachedNativeDpr || 1;
            const ps = Math.max(1, Math.round(this.pixelSize * scale));
            const sw = Math.max(1, Math.round(pw / ps));
            const sh = Math.max(1, Math.round(ph / ps));
            const tmp = new OffscreenCanvas(sw, sh);
            const tc = tmp.getContext('2d');
            tc.imageSmoothingEnabled = false;
            tc.drawImage(bitmap, 0, 0, sw, sh);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(tmp, 0, 0, pw, ph);
        }

        setSpriteExcluded(args, util) {
            const state = Scratch.Cast.toString(args.STATE);
            const myselfTarget = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
            if (myselfTarget) {
                if (state === 'excluded') {
                    this._excludedTargetIds.add(myselfTarget.id);
                    this._includedTargetIds.delete(myselfTarget.id);
                } else {
                    this._excludedTargetIds.delete(myselfTarget.id);
                    this._includedTargetIds.add(myselfTarget.id);
                }
            } else {
                const name = Scratch.Cast.toString(args.SPRITE);
                if (state === 'excluded') {
                    this._excludedNames.add(name);
                } else {
                    this._excludedNames.delete(name);
                }
            }
            this._markDirty();
        }

        isSpriteExcluded(args, util) {
            const myselfTarget = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
            if (myselfTarget) {
                return this._excludedTargetIds.has(myselfTarget.id);
            }
            const name = myselfTarget ? myselfTarget.sprite.name : Scratch.Cast.toString(args.SPRITE);
            return this._excludedNames.has(name);
        }

        _checkTouchingLight(target, li, sensitivity) {
            const s = Math.min(100, Math.max(0, sensitivity)) / 100;
            const sx = target.x;
            const sy = target.y;
            const lx = li.x;
            const ly = li.y;

            if (li.type === 'point') {
                const dist = Math.sqrt((sx - lx) ** 2 + (sy - ly) ** 2);
                return dist <= li.radius * s;
            } else if (li.type === 'area') {
                const hw = (li.width || 0) * s / 2;
                const hh = (li.height || 0) * s / 2;
                return sx >= lx - hw && sx <= lx + hw && sy >= ly - hh && sy <= ly + hh;
            } else if (li.type === 'spot') {
                const dx = sx - lx;
                const dy = sy - ly;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist >= li.radius * s) return false;
                const angle = Math.atan2(dy, dx);
                const dirRad = (90 - li.direction) * (Math.PI / 180);
                const delta = Math.abs(((angle - dirRad + Math.PI) % (2 * Math.PI)) - Math.PI);
                return delta <= li.arc * (Math.PI / 180);
            }
            return false;
        }

        spriteTouchingLight(args, util) {
            const li = this.lights[Scratch.Cast.toString(args.LIGHT)];
            if (!li) return false;
            const target = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
            if (!target) return false;
            return this._checkTouchingLight(target, li, 100);
        }

        spriteTouchingLightSensitivity(args, util) {
            const li = this.lights[Scratch.Cast.toString(args.LIGHT)];
            if (!li) return false;
            const target = this._resolveTarget(Scratch.Cast.toString(args.SPRITE), util);
            if (!target) return false;
            const sensitivity = Math.min(100, Math.max(0, Scratch.Cast.toNumber(args.SENSITIVITY)));
            return this._checkTouchingLight(target, li, sensitivity);
        }

        hexToRgb(hex) {
            const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
            return m ? [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255] : [1, 1, 1];
        }

        _getCameraState() {
            return this._getCameraStateByName(this.cameraFollowName || 'default');
        }

        _getCameraStateByName(name) {
            if (!isPenguinMod) return null;
            const runtime = Scratch.vm.runtime;
            if (typeof runtime.getCamera !== 'function') return null;
            try {
                return runtime.getCamera(name);
            } catch (e) {
                return null;
            }
        }

        setCameraFollow(args) {
            this.cameraFollow = Scratch.Cast.toString(args.STATE) === 'on';
            this._markDirty();
        }

        setCameraFollowName(args) {
            this.cameraFollowName = Scratch.Cast.toString(args.NAME) || 'default';
            this._markDirty();
        }

        setLightCameraFollow(args) {
            const id = Scratch.Cast.toString(args.ID);
            const state = Scratch.Cast.toString(args.STATE);
            if (!this.lights[id]) return;
            if (state === 'none') {
                this.lights[id].cameraOverride = 'none';
            } else if (state === 'global') {
                this.lights[id].cameraOverride = null;
            } else if (state === 'custom') {
                if (this.lights[id].cameraOverride === null || this.lights[id].cameraOverride === 'none') {
                    this.lights[id].cameraOverride = this.cameraFollowName || 'default';
                }
            }
            this._markDirty();
        }

        setLightCameraName(args) {
            const id = Scratch.Cast.toString(args.ID);
            const name = Scratch.Cast.toString(args.NAME) || 'default';
            if (!this.lights[id]) return;
            this.lights[id].cameraOverride = name;
            this._markDirty();
        }

        getLightCameraFollow(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (!this.lights[id]) return '';
            const ov = this.lights[id].cameraOverride;
            if (ov === null || ov === undefined) return 'global';
            if (ov === 'none') return 'none';
            return ov;
        }

        _fillUBOData(w, h) {
            const entries = [];
            const polygonPoints = [];
            for (const li of Object.values(this.lights)) {
                if (li.type === 'graph') {
                    const pts = this._getRenderedPoints(li);
                    let verts;
                    if (li.reading === 'map') {
                        verts = [];
                        for (let j = 0; j < pts.length; j += 2) {
                            verts.push(pts[j], pts[j + 1]);
                        }
                    } else {
                        verts = pts;
                    }
                    if (verts.length >= 2) {
                        const closedFlag = li.reading === 'map' ? 2 : (li.closed ? 1 : 0);
                        entries.push({
                            ...li,
                            ltype: 8,
                            polygonStart: polygonPoints.length,
                            polygonCount: verts.length,
                            closedFlag,
                            x: verts[0][0],
                            y: verts[0][1]
                        });
                        polygonPoints.push(...verts.map(p => ({point: p, light: li})));
                    }
                } else if (li.type === 'polygon') {
                    const pts = this._getRenderedPoints(li);
                    if (pts.length === 2) {
                        const [a,b] = pts;
                        entries.push({...li, ltype: 4, x: a[0], y: a[1], width: b[0], height: b[1]});
                    } else if (pts.length >= 3) {
                        entries.push({...li, ltype: 7, polygonStart: polygonPoints.length, polygonCount: pts.length});
                        polygonPoints.push(...pts.map(p => ({point: p, light: li})));
                    }
                } else if (li.type === 'segment') {
                    const pts = this._getRenderedPoints(li);
                    if (pts.length >= 2) {
                        const [a,b] = pts;
                        entries.push({...li, ltype: 4, x: a[0], y: a[1], width: b[0], height: b[1]});
                    }
                } else if (li.type === 'arc') {
                    const geom = this._arcGeometry(li);
                    if (geom) {
                        const thick = li.softness || li.radius || 20;
                        if (geom.mode === 'segment') {
                            entries.push({
                                ...li,
                                ltype: 4,
                                x: geom.x1,
                                y: geom.y1,
                                width: geom.x2,
                                height: geom.y2,
                                radius: thick
                            });
                        } else if (geom.mode === 'polyline' && geom.points && geom.points.length >= 2) {
                            const verts = geom.points;
                            entries.push({
                                ...li,
                                ltype: 8,
                                polygonStart: polygonPoints.length,
                                polygonCount: verts.length,
                                closedFlag: 0,
                                x: verts[0][0],
                                y: verts[0][1],
                                radius: thick
                            });
                            polygonPoints.push(...verts.map(p => ({point: p, light: li})));
                        } else if (geom.mode === 'doubleRay') {

                            const EXT = 1e5;
                            const verts = [];
                            for (const ray of geom.rays) {
                                const rad = (90 - ray.direction) * Math.PI / 180;
                                const dx = Math.cos(rad) * EXT;
                                const dy = Math.sin(rad) * EXT;
                                verts.push([ray.x, ray.y], [ray.x + dx, ray.y + dy]);
                            }
                            if (verts.length >= 2) {
                                entries.push({
                                    ...li,
                                    ltype: 8,
                                    polygonStart: polygonPoints.length,
                                    polygonCount: verts.length,
                                    closedFlag: 2,
                                    x: verts[0][0],
                                    y: verts[0][1],
                                    radius: thick
                                });
                                polygonPoints.push(...verts.map(p => ({point: p, light: li})));
                            }
                        } else if (geom.mode === 'arc' || geom.straight === false) {
                            entries.push({
                                ...li,
                                ltype: 10,
                                _arcCx: geom.cx,
                                _arcCy: geom.cy,
                                _arcR: geom.r,
                                _arcA0: geom.a0,
                                _arcA1: geom.a1,
                                _arcAM: geom.aM,
                                _arcCcw: geom.ccw,
                                _arcSweep: geom.sweep,
                                x: geom.cx,
                                y: geom.cy,
                                radius: geom.r
                            });
                        } else if (geom.straight) {

                            entries.push({
                                ...li,
                                ltype: 4,
                                x: geom.x1,
                                y: geom.y1,
                                width: geom.x2,
                                height: geom.y2,
                                radius: thick
                            });
                        }
                    }
                } else entries.push(li);
            }
            const n = entries.length;
            const needed = Math.max(12, n * 12);
            if (!this._uboData || this._uboData.length !== needed) this._uboData = new Float32Array(needed);
            const buf = this._uboData;
            const cameraCache = new Map();
            const getCamera = li => {
                if (!isPenguinMod) return null;
                const override = li.cameraOverride;
                if (override === 'none') return null;
                if (override == null && !this.cameraFollow) return null;
                const name = override == null ? (this.cameraFollowName || 'default') : override;
                if (!cameraCache.has(name)) cameraCache.set(name, this._getCameraStateByName(name));
                return cameraCache.get(name);
            };
            for (let i = 0; i < n; i++) {
                const li = entries[i], base = i * 12;
                const cam = getCamera(li);
                const cx = Number(cam?.pos?.[0]) || 0;
                const cy = Number(cam?.pos?.[1]) || 0;
                const rawScale = Number(cam?.scale);
                const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
                const radians = (Number(cam?.dir) || 0) * Math.PI / 180;
                const co = Math.cos(radians), si = Math.sin(radians);
                const transform = (x, y) => {
                    const dx = x - cx, dy = y - cy;
                    return [((dx * co - dy * si) * scale) + w * 0.5,
                    h * 0.5 - ((dx * si + dy * co) * scale)];
                };
                const [x, y] = transform(li.x, li.y);
                buf[base] = x;
                buf[base + 1] = y;
                buf[base + 2] = li.ltype;
                buf[base + 3] = (li.radius || 0) * scale;
                buf[base + 4] = li.cr;
                buf[base + 5] = li.cg;
                buf[base + 6] = li.cb;
                buf[base + 7] = (li.softness || 0) * (li.ltype === 2 ? scale : 1);
                if (li.ltype === 4) {
                    const [ex, ey] = transform(li.width, li.height);
                    buf[base + 8] = ex;
                    buf[base + 9] = ey;
                    buf[base + 10] = (li.direction - 90) * Math.PI / 180 - radians;
                    buf[base + 11] = Math.abs(li.arc) * Math.PI / 360;
                } else if (li.ltype === 7 || li.ltype === 8) {
                    buf[base + 8] = li.polygonStart;
                    buf[base + 9] = li.polygonCount;
                    buf[base + 10] = (li.direction - 90) * Math.PI / 180 - radians;

                    buf[base + 11] = li.ltype === 8 ? (li.closedFlag || 0) : (Math.abs(li.arc) * Math.PI / 360);
                } else if (li.ltype === 9) {

                    buf[base + 8] = (li.width || 0) * scale;
                    buf[base + 9] = (li.height || 0) * scale;
                    buf[base + 10] = (li.direction - 90) * Math.PI / 180 - radians;
                    buf[base + 11] = 0;
                } else if (li.ltype === 10) {

                    const [cx2, cy2] = transform(li._arcCx, li._arcCy);
                    const r = (li._arcR || 0) * scale;
                    const sample = (ang) => {
                        const wx = li._arcCx + Math.cos(ang) * li._arcR;
                        const wy = li._arcCy + Math.sin(ang) * li._arcR;
                        const [sx, sy] = transform(wx, wy);
                        return Math.atan2(sy - cy2, sx - cx2);
                    };
                    const s0 = sample(li._arcA0);
                    const s1 = sample(li._arcA1);
                    const sm = sample(li._arcAM != null ? li._arcAM : (li._arcA0 + li._arcA1) * 0.5);
                    const TWO_PI = Math.PI * 2;
                    const nrm = a => { let v = a % TWO_PI; if (v < 0) v += TWO_PI; return v; };
                    const from = nrm(s0), to = nrm(s1), mid = nrm(sm);
                    const ccwSw = (to - from + TWO_PI) % TWO_PI;
                    const cwSw = (from - to + TWO_PI) % TWO_PI;
                    const midCcw = (mid - from + TWO_PI) % TWO_PI;
                    const midCw = (from - mid + TWO_PI) % TWO_PI;
                    let ccw;
                    if (midCcw <= ccwSw + 1e-6 && midCw > cwSw + 1e-6) ccw = 1;
                    else if (midCw <= cwSw + 1e-6 && midCcw > ccwSw + 1e-6) ccw = -1;
                    else ccw = (ccwSw <= cwSw) ? 1 : -1;
                    buf[base] = cx2;
                    buf[base + 1] = cy2;
                    buf[base + 3] = r;
                    buf[base + 7] = (li.softness || li.radius || 20) * scale;

                    const screenSweep = ccw > 0
                    ? (to - from + TWO_PI) % TWO_PI
                    : (from - to + TWO_PI) % TWO_PI;
                    buf[base + 8] = s0;
                    buf[base + 9] = s1;
                    buf[base + 10] = ccw;
                    buf[base + 11] = screenSweep;
                } else {
                    buf[base + 8] = (li.width || 0) * scale;
                    buf[base + 9] = (li.height || 0) * scale;
                    buf[base + 10] = (li.direction - 90) * Math.PI / 180 - radians;
                    buf[base + 11] = Math.abs(li.arc) * Math.PI / 360;
                }
            }
            const polyBuf = new Float32Array(Math.max(4, polygonPoints.length * 4));
            for (let j = 0; j < polygonPoints.length; j++) {
                const {point, light} = polygonPoints[j];
                const cam = getCamera(light);
                const cx = Number(cam?.pos?.[0]) || 0;
                const cy = Number(cam?.pos?.[1]) || 0;
                const rawScale = Number(cam?.scale);
                const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1;
                const rad = (Number(cam?.dir) || 0) * Math.PI / 180;
                const dx = point[0] - cx, dy = point[1] - cy;
                polyBuf[j * 4] = (dx * Math.cos(rad) - dy * Math.sin(rad)) * scale + w * 0.5;
                polyBuf[j * 4 + 1] = h * 0.5 - (dx * Math.sin(rad) + dy * Math.cos(rad)) * scale;
            }
            this._polygonBuf = polyBuf;
            this._polygonCount = Math.max(1, polygonPoints.length);
            return n;
        }
      _markDirty() {this._dirty = true}

        _render() {
            if (this._mode === 'none') return;

            const effectiveExclusions = this._getEffectiveExclusionSet();
            const hasCutouts = effectiveExclusions.size > 0;
            const needsFrame = this._dirty || hasCutouts || (this.cameraFollow && isPenguinMod);
            if (!needsFrame) return;

            this._syncCanvasPosition();

            const w = Scratch.vm.runtime.stageWidth || 480;
            const h = Scratch.vm.runtime.stageHeight || 360;

            const renderer = Scratch.renderer;
            const glCanvas = Scratch.renderer.canvas;

            if (this._cachedPw === 0 && glCanvas && glCanvas.offsetWidth > 0) {
                this._syncCanvasPosition();
            }
            const pw = this._cachedPw || Math.max(1, Math.round(w * Math.min(window.devicePixelRatio || 1, 3)));
            const ph = this._cachedPh || Math.max(1, Math.round(h * Math.min(window.devicePixelRatio || 1, 3)));

            if (this.canvas.style.imageRendering !== '') {
                this.canvas.style.imageRendering = '';
            }

            const targetOpacity = String(this.shadowOpacity);
            if (this.canvas.style.opacity !== targetOpacity) {
                this.canvas.style.opacity = targetOpacity;
            }

            const targetBlend = this.bgOpacity < 0.01 ? 'screen' : 'multiply';
            if (this.canvas.style.mixBlendMode !== targetBlend) {
                this.canvas.style.mixBlendMode = targetBlend;
            }

            if (this._mode === 'worker') {
                const needsWorkerRender = this._dirty || (this.cameraFollow && isPenguinMod);
                if (needsWorkerRender) {
                    this._dirty = false;
                    const n = this._fillUBOData(w, h);
                    const ambientRGB = this._ambientRGB;
                    const msg = {
                        type: 'render',
                        w,
                        h,
                        pw,
                        ph,
                        visible: this.visible,
                        lightBuf: this._uboData,
                        polygonBuf: this._polygonBuf,
                        polygonCount: this._polygonCount,
                        n,
                        ambient: ambientRGB,
                        opacity: this.bgOpacity,
                        bloomAmount: this.bloomAmount,
                        bloomRadius: this.bloomRadius,
                        bloomThreshold: this.bloomThreshold,
                        contrast: this.contrast,
                        colorTemp: this.colorTemp,
                        volumetric: this.volumetric,
                    lightingMode: this.lightingMode,
                    fancylightingIntensity: this.fancylightingIntensity,
                    fancylightingInnerBrightness: this.fancylightingInnerBrightness,
                    };
                    if (this._workerReady) {
                        if (this._workerBusy) {
                            this._nextRender = msg;
                        } else {
                            this._workerBusy = true;
                            this._worker.postMessage(msg);
                        }
                    } else {
                        this._pendingRender = msg;
                    }
                }

                if (hasCutouts && this._lastGLBitmap && this._lastBitmapPw === pw && this._lastBitmapPh === ph) {
                    if (this.canvas.width !== pw || this.canvas.height !== ph) {
                        this.canvas.width = pw;
                        this.canvas.height = ph;
                    }
                    this._displayCtx.imageSmoothingEnabled = false;
                    this._displayCtx.clearRect(0, 0, pw, ph);
                    this._drawBitmapPixelated(this._displayCtx, this._lastGLBitmap, pw, ph);
                    this._applyCutouts(this._displayCtx, w, h, pw, ph, effectiveExclusions);
                    if (this.lightCanvas.width !== pw || this.lightCanvas.height !== ph) {
                        this.lightCanvas.width = pw;
                        this.lightCanvas.height = ph;
                    }
                    this._lightDisplayCtx.clearRect(0, 0, pw, ph);
                    if (this._lastLightBitmap) this._drawBitmapPixelated(this._lightDisplayCtx, this._lastLightBitmap, pw, ph);
                    this._applyCutouts(this._lightDisplayCtx, w, h, pw, ph, effectiveExclusions);
                }
                this.lightCanvas.style.opacity = this.volumetric > 0 ? '1' : '0';
                return;
            }

            const oc = this._glOffscreen;
            if (oc.width !== pw || oc.height !== ph) {
                oc.width = pw;
                oc.height = ph;
                this._glState = buildGLState(this._gl);
                if (this._lastGLBitmap) {
                    this._lastGLBitmap.close();
                    this._lastGLBitmap = null;
                }
                if (this._lastLightBitmap) {
                    this._lastLightBitmap.close();
                    this._lastLightBitmap = null;
                }
                this._lastBitmapPw = 0;
                this._lastBitmapPh = 0;
            }
            if (this.canvas.width !== pw || this.canvas.height !== ph) {
                this.canvas.width = pw;
                this.canvas.height = ph;
            }
            if (this.lightCanvas.width !== pw || this.lightCanvas.height !== ph) {
                this.lightCanvas.width = pw;
                this.lightCanvas.height = ph;
            }

            if (this._dirty || (this.cameraFollow && isPenguinMod)) {
                this._dirty = false;
                const n = this._fillUBOData(w, h);
                const ambientRGB = this._ambientRGB;

                const gl = this._gl;
                const {
                    prog,
                    vao,
                    u,
                    lightTex,
                    polygonTex
                } = this._glState;

                gl.viewport(0, 0, pw, ph);
                gl.clearColor(0, 0, 0, 0);
                gl.clear(gl.COLOR_BUFFER_BIT);

                if (this.visible) {
                    gl.useProgram(prog);
                    gl.uniform2f(u.res, w, h);
                    gl.uniform3f(u.ambient, ambientRGB[0], ambientRGB[1], ambientRGB[2]);
                    gl.uniform1f(u.opacity, this.bgOpacity);
                    gl.uniform1i(u.nLights, n);
                    gl.uniform1i(u.lightingMode, this.lightingMode ? 1 : 0);
                    gl.uniform1f(u.fancylightingIntensity, this.fancylightingIntensity);
                    gl.uniform1f(u.fancylightingInnerBrightness, this.fancylightingInnerBrightness);
                    gl.uniform1f(u.bloomAmount, this.bloomAmount);
                    gl.uniform1f(u.bloomRadius, this.bloomRadius);
                    gl.uniform1f(u.bloomThreshold, this.bloomThreshold);
                    gl.uniform1f(u.contrast, this.contrast);
                    gl.uniform1f(u.colorTemp, this.colorTemp);
                    gl.uniform1f(u.volumetric, this.volumetric);

                    if (n > 0) {
                        gl.activeTexture(gl.TEXTURE0);
                        gl.bindTexture(gl.TEXTURE_2D, lightTex);
                        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 3, n, 0, gl.RGBA, gl.FLOAT, this._uboData);
                        gl.uniform1i(u.lightTex, 0);
                        gl.activeTexture(gl.TEXTURE1);
                        gl.bindTexture(gl.TEXTURE_2D, polygonTex);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, this._polygonCount, 0, gl.RGBA, gl.FLOAT, this._polygonBuf);
                        gl.uniform1i(u.polygonTex, 1);
                    }

                    gl.bindVertexArray(vao);
                    gl.uniform1i(u.lightPass, 0);
                    gl.drawArrays(gl.TRIANGLES, 0, 6);
                }

                if (this._lastGLBitmap) this._lastGLBitmap.close();
                if (this._lastLightBitmap) this._lastLightBitmap.close();
                this._lastGLBitmap = oc.transferToImageBitmap();
                this._lastLightBitmap = null;

                if (this.visible && this.volumetric > 0 && n > 0) {
                    gl.clearColor(0, 0, 0, 0);
                    gl.clear(gl.COLOR_BUFFER_BIT);
                    gl.uniform1i(u.lightPass, 1);
                    gl.drawArrays(gl.TRIANGLES, 0, 6);
                    this._lastLightBitmap = oc.transferToImageBitmap();
                }
                this._lastBitmapPw = pw;
                this._lastBitmapPh = ph;
            }

            this._displayCtx.imageSmoothingEnabled = false;
            this._displayCtx.clearRect(0, 0, pw, ph);
            if (this._lastGLBitmap) this._drawBitmapPixelated(this._displayCtx, this._lastGLBitmap, pw, ph);
            this._applyCutouts(this._displayCtx, w, h, pw, ph, effectiveExclusions);

            this._lightDisplayCtx.imageSmoothingEnabled = false;
            this._lightDisplayCtx.clearRect(0, 0, pw, ph);
            if (this._lastLightBitmap) this._drawBitmapPixelated(this._lightDisplayCtx, this._lastLightBitmap, pw, ph);
            this._applyCutouts(this._lightDisplayCtx, w, h, pw, ph, effectiveExclusions);
            this.lightCanvas.style.opacity = this.volumetric > 0 ? '1' : '0';
        }

        setRenderSetting(args) {
            const setting = Scratch.Cast.toString(args.SETTING);
            const value = Scratch.Cast.toNumber(args.VALUE);
            if (!Number.isFinite(value)) return;
            switch (setting) {
                case 'shadowOpacity': this.shadowOpacity = Math.max(0, Math.min(1, value)); break;
                case 'bgOpacity': this.bgOpacity = Math.max(0, Math.min(1, value)); break;
                case 'bloomAmount': this.bloomAmount = Math.max(0, value); break;
                case 'bloomRadius': this.bloomRadius = Math.max(0, Math.min(1, value)); break;
                case 'bloomThreshold': this.bloomThreshold = Math.max(0, Math.min(1, value)); break;
                case 'pixelSize': this.pixelSize = Math.max(1, Math.round(value)); this._syncCanvasPosition(); break;
                case 'contrast': this.contrast = Math.max(0, value); break;
                case 'colorTemp': this.colorTemp = Math.max(-1, Math.min(1, value)); break;
                case 'volumetric': this.volumetric = Math.max(0, Math.min(2, value)); break;
                case 'fancylightingIntensity': this.fancylightingIntensity = Math.max(0, Math.min(1, value)); break;
                case 'fancylightingInnerBrightness': this.fancylightingInnerBrightness = Math.max(0, Math.min(2, value)); break;
                default: return;
            }
            this._saveRenderSettings();
            this._markDirty();
        }

        settingSetResetLightsOnStart(args) {
            this.resetLightsOnStart = (Scratch.Cast.toString(args.STATE) === 'on');
            this._saveRenderSettings();
        }

        settingResetAll() {
            this.shadowOpacity = RENDER_DEFAULTS.shadowOpacity;
            this.bgOpacity = RENDER_DEFAULTS.bgOpacity;
            this.ambient = RENDER_DEFAULTS.ambient;
            this._ambientRGB = this.hexToRgb(RENDER_DEFAULTS.ambient);
            this.bloomAmount = RENDER_DEFAULTS.bloomAmount;
            this.bloomRadius = RENDER_DEFAULTS.bloomRadius;
            this.bloomThreshold = RENDER_DEFAULTS.bloomThreshold;
            this.pixelated = RENDER_DEFAULTS.pixelated;
            this.pixelSize = RENDER_DEFAULTS.pixelSize;
            this.contrast = RENDER_DEFAULTS.contrast;
            this.colorTemp = RENDER_DEFAULTS.colorTemp;
            this.volumetric = RENDER_DEFAULTS.volumetric;
            this.lightingMode = false;
            this.fancylightingIntensity = RENDER_DEFAULTS.fancylightingIntensity;
            this.fancylightingInnerBrightness = RENDER_DEFAULTS.fancylightingInnerBrightness;
            this.resetLightsOnStart = RENDER_DEFAULTS.resetLightsOnStart;
            this.cameraFollow = RENDER_DEFAULTS.cameraFollow;
            this.cameraFollowName = RENDER_DEFAULTS.cameraFollowName;
            this.renderThread = RENDER_DEFAULTS.renderThread;
            this._switchRenderThread(this.renderThread);
            this._saveRenderSettings();
            this._markDirty();
        }

        settingGet(args) {
            const key = Scratch.Cast.toString(args.SETTING);
            switch (key) {
                case 'shadowOpacity': return this.shadowOpacity;
                case 'bgOpacity': return this.bgOpacity;
                case 'ambient': return isPM ? Color.Type.fromHex(this.ambient) : Color.Type.fromHex(this.ambient).toString();
                case 'bloomAmount': return this.bloomAmount;
                case 'bloomRadius': return this.bloomRadius;
                case 'bloomThreshold': return this.bloomThreshold;
                case 'pixelated': return this.pixelated ? 'on' : 'off';
                case 'pixelSize': return this.pixelSize;
                case 'contrast': return this.contrast;
                case 'colorTemp': return this.colorTemp;
                case 'volumetric': return this.volumetric;
                case 'lightingMode': return this.lightingMode ? 'fancy' : 'default';
                case 'fancylightingIntensity': return this.fancylightingIntensity;
                case 'fancylightingInnerBrightness': return this.fancylightingInnerBrightness;
                case 'resetLightsOnStart': return this.resetLightsOnStart ? 'on' : 'off';
                case 'renderThread': return this.renderThread;
                case 'cameraFollow': return this.cameraFollow ? 'on' : 'off';
                case 'cameraFollowName': return this.cameraFollowName;
                default: return '';
            }
        }

        setRenderThread(args) {
            const t = Scratch.Cast.toString(args.THREAD);
            if (t !== 'worker' && t !== 'main') return;
            if (this.renderThread === t) return;
            this.renderThread = t;
            this._switchRenderThread(t);
            this._saveRenderSettings();
        }

        _makeLightRuleBlock() {
            return genXML({
                opcode: 'getLightIdsWithRule',
                blockType: Scratch.BlockType.REPORTER,
                blockShape: Scratch.BlockShape.SQUARE,
                text: 'get light IDs with rule [INDEX] [VALUE] [IMG] [RULE]',
                hideFromPalette: true,
                allowDropAnywhere: true,
                arguments: {
                    INDEX: {fillIn: 'lightFilterIndex'},
                    VALUE: {fillIn: 'lightFilterValue'},
                    IMG: {type: Scratch.ArgumentType.IMAGE, dataURI: arrowURI},
                    RULE: {type: Scratch.ArgumentType.BOOLEAN, defaultValue: false}
                }
            });
        }

        _makeLightLoopBlock() {
            return genXML({
                opcode: 'forEachLightId',
                blockType: Scratch.BlockType.LOOP,
                branchCount: 1,
                hideFromPalette: true,
                text: 'for each light ID [INDEX] [VALUE] looping [DIRECTION]',
                arguments: {
                    INDEX: {fillIn: 'lightFilterIndex'},
                    VALUE: {fillIn: 'lightFilterValue'},
                    DIRECTION: {type: Scratch.ArgumentType.STRING, menu: 'lightLoopDirectionMenu'}
                }
            });
        }

        getInfo() {
            return {
                id: 'lightingEngine',
                name: 'Lighting',
                color1: '#3e4757',
                color2: '#353c4a',
                blocks: [
                    {opcode: 'openRenderSettings', blockType: Scratch.BlockType.BUTTON, hideFromPalette: false, text: 'Render Settings'},
                    '---',
                    {
                        opcode: 'glSupported',
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: 'browser supports lighting engine?'
                    },
                    {
                        opcode: 'lightEnabled',
                        blockType: Scratch.BlockType.BOOLEAN,
                        disableMonitor: false,
                        text: 'lighting engine on?'
                    },
                    {
                        opcode: 'renderMode',
                        blockType: Scratch.BlockType.REPORTER,
                        text: 'render mode'
                    },
                    '---',
                    {
                        opcode: 'toggleLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: '[STATE] light engine',
                        arguments: {
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'stateMenu'}
                        }
                    },
                    {
                        opcode: 'setSpriteExcluded',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set [SPRITE] as [STATE] from lighting',
                        arguments: {
                            SPRITE:{type: Scratch.ArgumentType.STRING, menu: 'spriteMenu'},
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'excludeMenu'}
                        }
                    },
                    {
                        opcode: 'isSpriteExcluded',
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: 'is [SPRITE] excluded from lighting?',
                        arguments: {
                            SPRITE: {type: Scratch.ArgumentType.STRING, menu: 'spriteMenu'}
                        }
                    },
                    {
                        opcode: 'spriteTouchingLight',
                        blockType: Scratch.BlockType.BOOLEAN,
                        hideFromPalette: true,
                        text: '[SPRITE] touching light [LIGHT]?',
                        arguments: {
                            SPRITE: {type: Scratch.ArgumentType.STRING, menu: 'spriteMenu'},
                            LIGHT: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'}
                        }
                    },
                    {
                        opcode: 'spriteTouchingLightSensitivity',
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: '[SPRITE] touching light [LIGHT] sensitivity [SENSITIVITY]%?',
                        arguments: {
                            SPRITE: {type: Scratch.ArgumentType.STRING, menu: 'spriteMenu'},
                            LIGHT: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            SENSITIVITY: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100}
                        }
                    },
                    '---',
                    {
                        blockType: Scratch.BlockType.LABEL,
                        hideFromPalette: !isPenguinMod,
                        text: 'PM Camera extension required:'
                    },
                    {
                        opcode: 'setCameraFollow',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: !isPenguinMod,
                        text: 'set camera follow [STATE]',
                        arguments: {
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'onOffMenu'}
                        }
                    },
                    {
                        opcode: 'setCameraFollowName',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: !isPenguinMod,
                        text: 'set camera to follow [NAME]',
                        arguments: {
                            NAME: {type: Scratch.ArgumentType.STRING, defaultValue: 'default'}
                        }
                    },
                    '---',
                    {
                        opcode: 'setLightCameraFollow',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: !isPenguinMod,
                        text: 'set light [ID] camera follow [STATE]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'lightCameraFollowMenu'}
                        }
                    },
                    {
                        opcode: 'setLightCameraName',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: !isPenguinMod,
                        text: 'set light [ID] to follow camera [NAME]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            NAME: {type: Scratch.ArgumentType.STRING, defaultValue: 'default'}
                        }
                    },
                    {
                        opcode: 'getLightCameraFollow',
                        blockType: Scratch.BlockType.REPORTER,
                        hideFromPalette: !isPenguinMod,
                        text: 'light [ID] camera follow',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'}
                        }
                    },
                    '---',
                    {
                        blockType: Scratch.BlockType.LABEL,
                        text: 'Ambient & Shadow'
                    },
                    {
                        opcode: 'setAmbient',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set ambient light to [COLOR]',
                        arguments: {
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#333333'}
                        }
                    },
                    {
                        opcode: 'setShadowOpacity',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set overlay opacity to [OPACITY]%',
                        arguments: {
                            OPACITY: {type: Scratch.ArgumentType.NUMBER, defaultValue: 85}
                        }
                    },
                    {
                        opcode: 'setBgOpacity',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set background opacity to [OPACITY]%',
                        arguments: {
                            OPACITY: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100}
                        }
                    },
                    '---',
                    {
                        blockType: Scratch.BlockType.LABEL,
                        text: 'Create Lights'
                    },
                    {
                        opcode: 'createPointLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create point [ID] at x: [X] y: [Y] radius: [RADIUS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'point1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            RADIUS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 150},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createRingLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create ring [ID] at x: [X] y: [Y] radius: [RADIUS] thickness: [THICKNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'ring1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            RADIUS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100},
                            THICKNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 50},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createSegmentLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create segment [ID] from x: [X1] y: [Y1] to x: [X2] y: [Y2] midpoint [MIDPOINT] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'segment1'},
                            X1: {type: Scratch.ArgumentType.NUMBER, defaultValue: -100},
                            Y1: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            X2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100},
                            Y2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            MIDPOINT: {type: Scratch.ArgumentType.STRING, menu: 'midpointMenu'},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 50},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createRayLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create ray [ID] at x: [X] y: [Y] direction: [DIRECTION] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'ray1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            DIRECTION: {type: Scratch.ArgumentType.ANGLE, defaultValue: 90},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 50},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createLineLight', blockType: Scratch.BlockType.COMMAND,
                        text: 'create line [ID] at x: [X] y: [Y] direction: [DIRECTION] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'line1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            DIRECTION: {type: Scratch.ArgumentType.ANGLE, defaultValue: 90},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 50},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createSpotLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create spot [ID] at x: [X] y: [Y] direction: [DIRECTION] angle: [ANGLE]\u00b0 radius: [RADIUS] color: [COLOR] softness: [SOFTNESS]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'spot1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100},
                            DIRECTION: {type: Scratch.ArgumentType.ANGLE, defaultValue: 180},
                            ANGLE: {type: Scratch.ArgumentType.ANGLE, defaultValue: 40},
                            RADIUS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 200},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 10}
                        }
                    },
                    {
                        opcode: 'createAreaLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create area [ID] at x: [X] y: [Y] width: [WIDTH] height: [HEIGHT] color: [COLOR] softness: [SOFTNESS]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'area1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            WIDTH: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100},
                            HEIGHT: {type: Scratch.ArgumentType.NUMBER, defaultValue: 60},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 40}
                        }
                    },
                    '---',
                    {
                        opcode: 'createGraphLight', blockType: Scratch.BlockType.COMMAND,
                        text: 'create graph [ID] using points: [POINTS] with midpoint: [MIDPOINT] reading mode: [READING] close: [CLOSE] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'graph1'},
                            POINTS: {type: Scratch.ArgumentType.STRING, shape: Scratch.BlockShape.SQUARE, defaultValue: '[-200,0,-180,20,-140,-20,-100,20,-60,-20,-20,20,20,-20,60,20,100,-20,140,20,180,-20,200,0]'},
                            READING: {type: Scratch.ArgumentType.STRING, menu: 'graphReadingMenu'},
                            CLOSE: {type: Scratch.ArgumentType.STRING, menu: 'graphCloseMenu'},
                            MIDPOINT: {type: Scratch.ArgumentType.STRING, menu: 'midpointMenu'},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 40},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createPolygonLight', blockType: Scratch.BlockType.COMMAND,
                        text: 'create polygon [ID] using points: [POINTS] with midpoint: [MIDPOINT] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'polygon1'},
                            POINTS: {type: Scratch.ArgumentType.STRING, shape: Scratch.BlockShape.SQUARE, defaultValue: '[0,100,-95.11,30.9,-58.78,-80.9,58.78,-80.9,95.11,30.9]'},
                            MIDPOINT: {type: Scratch.ArgumentType.STRING, shape: Scratch.BlockShape.SQUARE, defaultValue: '[]'},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 50},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createExtendLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create extending [ID] at x: [X] y: [Y] direction: [DIRECTION] forwards: [FORWARD] backwards: [BACK] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'extend1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            DIRECTION: {type: Scratch.ArgumentType.ANGLE, defaultValue: 90},
                            FORWARD: {type: Scratch.ArgumentType.NUMBER, defaultValue: 150},
                            BACK: {type: Scratch.ArgumentType.NUMBER, defaultValue: 50},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 40},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    {
                        opcode: 'createArcLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'create arc [ID] starting at x: [X1] y: [Y1] ending at x: [X2] y: [Y2] while going through x: [X3] y: [Y3] softness: [SOFTNESS] color: [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'arc1'},
                            X1: {type: Scratch.ArgumentType.NUMBER, defaultValue: -100},
                            Y1: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            X2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 100},
                            Y2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            X3: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y3: {type: Scratch.ArgumentType.NUMBER, defaultValue: 80},
                            SOFTNESS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 30},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff'}
                        }
                    },
                    '---',
                    {blockType: Scratch.BlockType.LABEL, text: 'Modify Lights'},
                    {
                        opcode: 'setLightProp',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set [PROP] of light [ID] to [VAL]',
                        arguments: {
                            PROP: {type: Scratch.ArgumentType.STRING, menu: 'propMenu'},
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            VAL: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0}
                        }
                    },
                    {
                        opcode: 'changeLightProp',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'change [PROP] of light [ID] by [VAL]',
                        arguments: {
                            PROP: {type: Scratch.ArgumentType.STRING, menu: 'propMenu'},
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            VAL: {type: Scratch.ArgumentType.NUMBER, defaultValue: 10}
                        }
                    },
                    {
                        opcode: 'pointLightTowards',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'let [ID] point towards [SPRITE]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            SPRITE: {type: Scratch.ArgumentType.STRING, menu: 'pointTowardsMenu'}
                        }
                    },
                    {
                        opcode: 'setLightXY',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set [ID] to x: [X] y: [Y]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            X: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0}
                        }
                    },
                    '---',
                    {
                        opcode: 'setLightMidpoint',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set midpoint of [ID] to [MIDPOINT]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'segment1'},
                            MIDPOINT: {type: Scratch.ArgumentType.STRING, menu: 'midpointMenu'}
                        }
                    },
                    {
                        opcode: 'setLightColor',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set color of [ID] to [COLOR]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            COLOR: {type: Scratch.ArgumentType.COLOR, defaultValue: '#ff0000'}
                        }
                    },
                    {
                        opcode: 'moveLightSteps',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'move [ID] [STEPS] steps',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            STEPS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 10}
                        }
                    },
                    '---',
                    {blockType: Scratch.BlockType.LABEL, text: 'Read Lights'},
                    {
                        opcode: 'getLightPoints',
                        blockType: Scratch.BlockType.REPORTER,
                        blockShape: Scratch.BlockShape.SQUARE,
                        text: '[WHICH] points of [ID]',
                        arguments: {
                            WHICH: {type: Scratch.ArgumentType.STRING, menu: 'pointsWhichMenu'},
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'graph1'}
                        }
                    },
                    {
                        opcode: 'getLightProp',
                        blockType: Scratch.BlockType.REPORTER,
                        text: '[PROP] of [ID]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'},
                            PROP: {type: Scratch.ArgumentType.STRING, menu: 'propMenuFull'}
                        }
                    },
                    {
                        opcode: 'lightExists',
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: '[ID] exists?',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'
                            }
                        }
                    },
                    '---',
                    {blockType: Scratch.BlockType.LABEL, text: 'Manage'},
                    {
                        opcode: 'deleteLight',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'delete light [ID]',
                        arguments: {
                            ID: {type: Scratch.ArgumentType.STRING, defaultValue: 'light1'}
                        }
                    },
                    {
                        opcode: 'deleteLights',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'delete lights [ARRAY]',
                        arguments: {
                            ARRAY: {type: Scratch.ArgumentType.STRING, shape: Scratch.BlockShape.SQUARE, defaultValue: '[]', exemptFromNormalization: true}
                        }
                    },
                    {
                        opcode: 'clearLights',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'clear all lights'
                    },
                    '---',
                    {blockType: Scratch.BlockType.LABEL, text: 'Convenience'},
                    {
                        opcode: 'lightning',
                        blockType: Scratch.BlockType.REPORTER,
                        blockShape: Scratch.BlockShape.SQUARE,
                        text: 'lightning from x1: [X1] y1: [Y1] to x2: [X2] y2: [Y2] length: [LENGTH] height: [HEIGHT] frequency: [FREQUENCY] variation: [VARIATION]',
                        arguments: {
                            X1: {type: Scratch.ArgumentType.NUMBER, defaultValue: -200},
                            Y1: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            X2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 200},
                            Y2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            LENGTH: {type: Scratch.ArgumentType.NUMBER, defaultValue: 10},
                            HEIGHT: {type: Scratch.ArgumentType.NUMBER, defaultValue: 5},
                            FREQUENCY: {type: Scratch.ArgumentType.NUMBER, defaultValue: 5},
                            VARIATION: {type: Scratch.ArgumentType.NUMBER, defaultValue: 5}
                        }, color1: "#748bee", color2: "#6178d1", color3: "#4d63b4",
                    },
                    {
                        opcode: 'planar',
                        blockType: Scratch.BlockType.REPORTER,
                        blockShape: Scratch.BlockShape.SQUARE,
                        text: 'planar graph [POINTS]',
                        arguments: {
                            POINTS: {type: Scratch.ArgumentType.STRING, shape: Scratch.BlockShape.SQUARE, defaultValue: '[0,100,-95.11,30.9,-58.78,-80.9,58.78,-80.9,95.11,30.9,0,0]'}
                        }, color1: "#748bee", color2: "#6178d1", color3: "#4d63b4",
                    },
                    {
                        opcode: 'planarSegment',
                        blockType: Scratch.BlockType.REPORTER,
                        blockShape: Scratch.BlockShape.SQUARE,
                        text: 'planar graph [POINTS] with segment x1: [X1] y1: [Y1] x2: [X2] y2: [Y2]',
                        arguments: {
                            POINTS: {type: Scratch.ArgumentType.STRING,shape: Scratch.BlockShape.SQUARE, defaultValue: '[0,100,-95.11,30.9,-58.78,-80.9,58.78,-80.9,95.11,30.9]'},
                            X1: {type: Scratch.ArgumentType.NUMBER, defaultValue: -142.7},
                            Y1: {type: Scratch.ArgumentType.NUMBER, defaultValue: -46.3},
                            X2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0},
                            Y2: {type: Scratch.ArgumentType.NUMBER, defaultValue: 0}
                        }, color1: "#748bee", color2: "#6178d1", color3: "#4d63b4",
                    },
                    '---',
                    {
                        opcode: 'setColorHue',
                        text: 'set color of [COLOR] to [H]',
                        arguments: {
                            COLOR: {type: ArgumentType.COLOR, defaultValue: '#ff7aab'},
                            H: {type: ArgumentType.NUMBER, defaultValue: 0}
                        }, ...Color.Block, color1: '#f04a87', color2: '#d8427a', color3: '#c03b6c',
                    },
                    {
                        opcode: 'setColorSaturation',
                        text: 'set saturation of [COLOR] to [S]',
                        arguments: {
                            COLOR: {type: ArgumentType.COLOR, defaultValue: '#ff7aab'},
                            S: {type: ArgumentType.NUMBER, defaultValue: 100}
                        }, ...Color.Block, color1: '#f04a87', color2: '#d8427a', color3: '#c03b6c',
                    },
                    {
                        opcode: 'setColorBrightness',
                        text: 'set brightness of [COLOR] to [B]',
                        arguments: {
                            COLOR: {type: ArgumentType.COLOR, defaultValue: '#ff7aab'},
                            B: {type: ArgumentType.NUMBER, defaultValue: 100}
                        }, ...Color.Block, color1: '#f04a87', color2: '#d8427a', color3: '#c03b6c',
                    },
                    {
                        opcode: 'setColorEffect',
                        text: 'apply color effect [EFFECT] to [COLOR]',
                        arguments: {
                            COLOR: {type: ArgumentType.COLOR, defaultValue: '#ff7aab'},
                            EFFECT: {type: ArgumentType.NUMBER, defaultValue: 25}
                        }, ...Color.Block, color1: '#f04a87', color2: '#d8427a', color3: '#c03b6c',
                    },
                    '---',
                    genRegenReporter('lightFilterIndex', 'index'),
                    genRegenReporter('lightFilterValue', 'value'),
                    ...this._makeLightRuleBlock(),
                    ...this._makeLightLoopBlock(),
                    '---',
                    {blockType: Scratch.BlockType.LABEL, text: 'Settings & Utilities'},
                    {
                        opcode: 'settingSetPixelated',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: false,
                        text: 'turn pixelated rendering [STATE]',
                        arguments: {
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'onOffMenu'}
                        }
                    },
                    {
                        opcode: 'settingSetResetLightsOnStart',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: false,
                        text: 'set reset lights on project start [STATE]',
                        arguments: {
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'onOffMenu'}
                        }
                    },
                    {
                        opcode: 'setRenderThread',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set render thread to [THREAD]',
                        arguments: {
                            THREAD: {type: Scratch.ArgumentType.STRING, menu: 'renderThreadMenu'}
                        }
                    },
                    {
                        opcode: 'setLightingMode',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set lighting mode to [STATE]',
                        arguments: {
                            STATE: {type: Scratch.ArgumentType.STRING, menu: 'lightingModeMenu'}
                        }
                    },
                    {
                        opcode: 'setRenderSetting',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'set render setting [SETTING] to [VALUE]',
                        arguments: {
                            SETTING: {type: Scratch.ArgumentType.STRING, menu: 'numericSettingMenu'},
                            VALUE: {type: Scratch.ArgumentType.NUMBER, defaultValue: 1}
                        }
                    },
                    '---',
                    {
                        opcode: 'getLightIds',
                        blockType: Scratch.BlockType.REPORTER,
                        blockShape: Scratch.BlockShape.SQUARE,
                        text: 'all light IDs'
                    },
                    {
                        opcode: 'settingGet',
                        blockType: Scratch.BlockType.REPORTER,
                        hideFromPalette: false,
                        disableMonitor: true,
                        text: 'get [SETTING]',
                        arguments: {
                            SETTING: {type: Scratch.ArgumentType.STRING, menu: 'settingMenu'}
                        }
                    },
                    {
                        opcode: 'settingResetAll',
                        blockType: Scratch.BlockType.COMMAND,
                        hideFromPalette: false,
                        text: 'reset all render settings to defaults'
                    },
                    '---',
                    {
                        opcode: 'exportSettingsJSON',
                        blockType: Scratch.BlockType.REPORTER,
                        blockShape: Scratch.BlockShape.PLUS,
                        disableMonitor: true,
                        text: 'export settings as JSON'
                    },
                    {
                        opcode: 'importSettingsJSON',
                        blockType: Scratch.BlockType.COMMAND,
                        text: 'import settings from JSON [JSON]',
                        arguments: {
                            JSON: {type: Scratch.ArgumentType.STRING, defaultValue: '{}'}
                        }
                    },
                ],
                  menus: {
                      graphReadingMenu: {acceptReporters: false, items: ['draw', 'map']},
                      graphCloseMenu: {acceptReporters: false, items: ['off', 'on']},
                    lightLoopDirectionMenu: {
                        acceptReporters: false,
                        items: [
                            {text: Scratch.translate("forwards"), value: "forwards"},
                            {text: Scratch.translate("backwards"), value: "backwards"}
                        ]
                    },
                    stateMenu: {
                        acceptReporters: false,
                        items: ['show', 'hide']
                    },
                    excludeMenu: {
                        acceptReporters: false,
                        items: ['excluded', 'included']
                    },
                    spriteMenu: {
                        acceptReporters: true,
                        items: '_getSpriteMenuItems'
                    },
                    pointTowardsMenu: {
                        acceptReporters: true,
                        items: '_getPointTowardsMenuItems'
                    },
                    midpointMenu: {
                        acceptReporters: true,
                        items: [
                            {text: 'starting position', value: 'start'},
                            {text: 'ending position', value: 'end'},
                            {text: 'find midpoint', value: 'mid'}
                        ]
                    },
                    pointsWhichMenu: {
                        acceptReporters: false,
                        items: [
                            {text: 'original', value: 'original'},
                            {text: 'rendered', value: 'rendered'}
                        ]
                    },
                    propMenu: {
                        acceptReporters: false,
                        items: [
                            {text: 'x position', value: 'x'},
                            {text: 'y position', value: 'y'},
                            'radius', 'width', 'height', 'direction', 'arc', 'softness'
                        ]
                    },
                    propMenuFull: {
                        acceptReporters: false,
                        items: [
                            {text: 'x position', value: 'x'},
                            {text: 'y position', value: 'y'},
                            'radius', 'width', 'height', 'direction', 'arc', 'softness', 'color', 'type',
                            {text: 'graphing mode', value: 'graphing mode'},
                            {text: 'midpoint', value: 'midpoint'}
                        ]
                    },
                    onOffMenu: {
                        acceptReporters: false,
                        items: ['on', 'off']
                    },
                    lightingModeMenu: {
                        acceptReporters: false,
                        items: ['fancy', 'default']
                    },
                    lightCameraFollowMenu: {
                        acceptReporters: false,
                        items: ['global', 'none', 'custom']
                    },
                    numericSettingMenu: {
                        acceptReporters: false,
                        items: [
                            'shadowOpacity',
                            'bgOpacity',
                            'bloomAmount',
                            'bloomRadius',
                            'bloomThreshold',
                            'pixelSize',
                            'contrast',
                            'colorTemp',
                            'volumetric',
                            'fancylightingIntensity',
                            'fancylightingInnerBrightness'
                        ]
                    },
                    settingMenu: {
                        acceptReporters: false,
                        items: ['shadowOpacity', 'bgOpacity', 'ambient', 'bloomAmount', 'bloomRadius', 'bloomThreshold', 'pixelated', 'pixelSize', 'contrast', 'colorTemp', 'volumetric', 'lightingMode', 'fancylightingIntensity', 'fancylightingInnerBrightness', 'resetLightsOnStart', 'renderThread', 'cameraFollow', 'cameraFollowName']
                    },
                    renderThreadMenu: {
                        acceptReporters: false,
                        items: ['worker', 'main']
                    },
                }
            };
        }

        glSupported() {
            return this._mode !== 'none';
        }
        renderMode() {
            return this._mode;
        }

        settingSetPixelated(args) {
            this.pixelated = (Scratch.Cast.toString(args.STATE) === 'on');
            this._saveRenderSettings();
            this._syncCanvasPosition();
            this._markDirty();
        }

        setAmbient(args) {
            this.ambient = Scratch.Cast.toString(args.COLOR);
            this._ambientRGB = this.hexToRgb(this.ambient);
            this._markDirty();
        }

        setShadowOpacity(args) {
            this.shadowOpacity = Math.max(0, Math.min(100, Scratch.Cast.toNumber(args.OPACITY))) / 100;
            this._markDirty();
        }

        setBgOpacity(args) {
            this.bgOpacity = Math.max(0, Math.min(100, Scratch.Cast.toNumber(args.OPACITY))) / 100;
            this._markDirty();
        }

        _cacheRGB(li, hex) {
            [li.cr, li.cg, li.cb] = this.hexToRgb(hex || '#ffffff');
        }

        _parsePoints(value) {
            let data = value;
            if (!Array.isArray(data)) {
                try { data = JSON.parse(String(value)); }
                catch (_) { return []; }
            }
            if (!Array.isArray(data)) return [];
            let points;
            if (data.every(v => Array.isArray(v))) points = data;
            else {
                if (data.length % 2) return [];
                points = [];
                for (let i = 0; i < data.length; i += 2) points.push([+data[i], +data[i + 1]]);
            }
            if (points.length < 2) return [];
            return points.map(p => [+p[0], +p[1]]);
        }

        createGraphLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const reading = Scratch.Cast.toString(args.READING);
            const closed = Scratch.Cast.toString(args.CLOSE) === 'on';
            if (reading !== 'draw' && reading !== 'map') return;
            if (!['on', 'off'].includes(Scratch.Cast.toString(args.CLOSE))) return;
            const points = this._parsePoints(args.POINTS);
            if (!points.length) return;
            if (reading === 'map' && points.length % 2 !== 0) return;
            if (reading === 'map' && closed) return;
            const li = {
                type: 'graph',
                ltype: 4,
                reading,
                closed,
                radius: +args.SOFTNESS,
                direction: 90,
                arc: 360,
                softness: 0,
                color: Scratch.Cast.toString(args.COLOR)
            };
            this._initComplexPoints(li, points, args.MIDPOINT);
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createPolygonLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const points = this._parsePoints(args.POINTS);
            if (!points.length) return;
            const li = {
                type: 'polygon',
                ltype: 4,
                radius: +args.SOFTNESS,
                direction: 90,
                arc: 360,
                softness: 0,
                color: Scratch.Cast.toString(args.COLOR)
            };
            this._initComplexPoints(li, points, args.MIDPOINT);
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createLineLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const li = {
                type: 'line',
                ltype: 6,
                x: +args.X,
                y: +args.Y,
                radius: +args.SOFTNESS,
                direction: +args.DIRECTION,
                width: 0,
                height: 0,
                arc: 0,
                softness: 0,
                color: Scratch.Cast.toString(args.COLOR)
            };
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createPointLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const li = {
                type: 'point',
                ltype: 0,
                x: +args.X,
                y: +args.Y,
                color: Scratch.Cast.toString(args.COLOR),
                radius: +args.RADIUS,
                width: 0,
                height: 0,
                direction: 90,
                arc: 360,
                softness: 0
            };
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createSpotLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const li = {
                type: 'spot',
                ltype: 1,
                x: +args.X,
                y: +args.Y,
                color: Scratch.Cast.toString(args.COLOR),
                radius: +args.RADIUS,
                direction: +args.DIRECTION,
                arc: +args.ANGLE,
                softness: +args.SOFTNESS * (Math.PI / 180),
                width: 0,
                height: 0
            };
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createAreaLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const li = {
                type: 'area',
                ltype: 2,
                x: +args.X,
                y: +args.Y,
                color: Scratch.Cast.toString(args.COLOR),
                width: +args.WIDTH,
                height: +args.HEIGHT,
                softness: +args.SOFTNESS,
                radius: 0,
                direction: 90,
                arc: 360
            };
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createRingLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;

            const li = {
                type: 'ring',
                ltype: 3,
                x: +args.X,
                y: +args.Y,
                color: Scratch.Cast.toString(args.COLOR),
                radius: +args.RADIUS,
                width: +args.THICKNESS,
                height: 0,
                direction: 90,
                arc: 360,
                softness: 0
            };

            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createSegmentLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === "ALL") return;

            const li = {
                type: "segment",
                ltype: 4,
                radius: +args.SOFTNESS,
                color: Scratch.Cast.toString(args.COLOR),
                direction: 90,
                arc: 360,
                softness: 0
            };
            this._initComplexPoints(li, [[+args.X1, +args.Y1], [+args.X2, +args.Y2]], args.MIDPOINT);
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createRayLight(args) {
            const id = Scratch.Cast.toString(args.ID);

            const li = {
                type: "ray",
                ltype: 5,
                x: +args.X,
                y: +args.Y,
                radius: +args.SOFTNESS,
                direction: +args.DIRECTION,
                arc: 0,
                width: 0,
                height: 0,
                softness: 0,
                color: Scratch.Cast.toString(args.COLOR)
            };

            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createExtendLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const li = {
                type: 'extend',
                ltype: 9,
                x: +args.X,
                y: +args.Y,
                direction: +args.DIRECTION,
                width: Math.max(0, +args.FORWARD),
                height: Math.max(0, +args.BACK),
                radius: +args.SOFTNESS,
                arc: 0,
                softness: 0,
                color: Scratch.Cast.toString(args.COLOR)
            };
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        createArcLight(args) {
            const id = Scratch.Cast.toString(args.ID);
            if (id === 'ALL') return;
            const points = [[+args.X1, +args.Y1], [+args.X2, +args.Y2], [+args.X3, +args.Y3]];
            const li = {
                type: 'arc',
                ltype: 10,
                radius: +args.SOFTNESS,
                softness: +args.SOFTNESS,
                direction: 90,
                arc: 0,
                color: Scratch.Cast.toString(args.COLOR)
            };
            this._initComplexPoints(li, points);
            this._cacheRGB(li, li.color);
            this.lights[id] = li;
            this._markDirty();
        }

        _parseMidpointSpec(spec) {
            if (spec == null) return 'mid';
            if (Array.isArray(spec)) {
                if (spec.length >= 2 && Number.isFinite(Number(spec[0])) && Number.isFinite(Number(spec[1]))) {
                    return [Number(spec[0]), Number(spec[1])];
                }
                return 'mid';
            }
            const raw = Scratch.Cast.toString(spec).trim();
            const key = raw.toLowerCase();
            if (key === 'start' || key === 'start point') return 'start';
            if (key === 'end' || key === 'end point') return 'end';
            if (key === 'mid' || key === 'find midpoint' || key === 'midpoint' || key === '') return 'mid';
            try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length >= 2 &&
                Number.isFinite(Number(parsed[0])) && Number.isFinite(Number(parsed[1]))) {
                    return [Number(parsed[0]), Number(parsed[1])];
                }
            } catch (_) {}
            return 'mid';
        }

        _computeMidpoint(pts, spec, reading) {
            const mode = this._parseMidpointSpec(spec);
            if (Array.isArray(mode)) return [mode[0], mode[1]];
            if (!pts || pts.length === 0) return [0, 0];
            if (mode === 'start') return [pts[0][0], pts[0][1]];
            if (mode === 'end') return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
            const a = pts[0];
            const b = pts[pts.length - 1];
            return [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
        }

        _applyMidpoint(li, spec) {
            const pts = li.points;
            if (!pts || !pts.length) return;
            const mid = this._computeMidpoint(pts, spec, li.reading);
            li.midpointSpec = Array.isArray(this._parseMidpointSpec(spec))
            ? [mid[0], mid[1]]
            : this._parseMidpointSpec(spec);
            li.midpoint = [mid[0], mid[1]];
            li.anchorX = mid[0];
            li.anchorY = mid[1];
            li.x = mid[0];
            li.y = mid[1];
        }

        _initComplexPoints(li, worldPoints, midpointSpec) {
            const pts = worldPoints.map(p => [Number(p[0]), Number(p[1])]);
            li.points = pts;
            li.direction = Number.isFinite(Number(li.direction)) ? Number(li.direction) : 90;
            li.anchorDir = li.direction;
            if (pts.length >= 2) {
                li.width = pts[1][0];
                li.height = pts[1][1];
            }
            this._applyMidpoint(li, midpointSpec == null ? 'mid' : midpointSpec);
        }

        _scratchRot(deltaDirDeg) {

            const rad = -deltaDirDeg * Math.PI / 180;
            return {c: Math.cos(rad), s: Math.sin(rad)};
        }

        _getRenderedPoints(li) {
            const pts = li.points;
            if (!pts || !pts.length) return [];
            const ax = Number.isFinite(li.anchorX) ? li.anchorX : li.x;
            const ay = Number.isFinite(li.anchorY) ? li.anchorY : li.y;
            const ad = Number.isFinite(li.anchorDir) ? li.anchorDir : 0;
            const dAng = (Number(li.direction) || 0) - ad;
            const {c, s} = this._scratchRot(dAng);
            const ox = Number(li.x) || 0;
            const oy = Number(li.y) || 0;
            return pts.map(([px, py]) => {
                const lx = px - ax;
                const ly = py - ay;
                return [lx * c - ly * s + ox, lx * s + ly * c + oy];
            });
        }

        _arcGeometry(li) {
            const pts = this._getRenderedPoints(li);
            if (!pts || pts.length < 3) return null;
            const [x1, y1] = pts[0], [x2, y2] = pts[1], [x3, y3] = pts[2];
            if (![x1, y1, x2, y2, x3, y3].every(Number.isFinite)) return null;

            const chord = Math.hypot(x2 - x1, y2 - y1);
            const maxR = Math.max(5e4, chord * 250);

            const colFall = () => {
                if (chord < 1e-8) {
                    const dx = x3 - x1, dy = y3 - y1;
                    const len = Math.hypot(dx, dy);
                    if (len < 1e-8) {
                        return {mode: 'segment', x1, y1, x2: x1 + 1e-3, y2: y1};
                    }
                    const mDeg = Math.atan2(dy, dx) * 180 / Math.PI;
                    const sDir = 90 - mDeg;
                    return {
                        mode: 'doubleRay',
                        rays: [
                            {x: x1, y: y1, direction: sDir},
                            {x: x1, y: y1, direction: sDir + 180}
                        ]
                    };
                }
                const ux = (x2 - x1) / chord, uy = (y2 - y1) / chord;
                const t = ((x3 - x1) * ux + (y3 - y1) * uy) / chord;
                const mDeg = Math.atan2(uy, ux) * 180 / Math.PI;
                const dirA = 90 - mDeg;
                const dirO = dirA + 180;
                if (t >= -1e-6 && t <= 1 + 1e-6) {
                    return {mode: 'segment', x1, y1, x2, y2};
                }
                if (t > 1) {
                    return {
                        mode: 'doubleRay',
                        rays: [
                            {x: x2, y: y2, direction: dirA},
                            {x: x1, y: y1, direction: dirO}
                        ]
                    };
                }
                return {
                    mode: 'doubleRay',
                    rays: [
                        {x: x1, y: y1, direction: dirO},
                        {x: x2, y: y2, direction: dirA}
                    ]
                };
            };

            const nx = -(y2 - y1) / chord, ny = (x2 - x1) / chord;
            const midOff = (x3 - x1) * nx + (y3 - y1) * ny;
            if (Math.abs(midOff) < 0.5) return colFall();

            const area2 = x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2);
            const d = 2 * area2;
            if (Math.abs(d) < 1e-10) return colFall();

            const cx = ((x1 * x1 + y1 * y1) * (y2 - y3) + (x2 * x2 + y2 * y2) * (y3 - y1) + (x3 * x3 + y3 * y3) * (y1 - y2)) / d;
            const cy = ((x1 * x1 + y1 * y1) * (x3 - x2) + (x2 * x2 + y2 * y2) * (x1 - x3) + (x3 * x3 + y3 * y3) * (x2 - x1)) / d;
            if (!Number.isFinite(cx) || !Number.isFinite(cy)) return colFall();

            const r = Math.hypot(x1 - cx, y1 - cy);
            if (!Number.isFinite(r) || r > maxR || r < 1e-6) return colFall();

            const d3 = Math.hypot(x3 - cx, y3 - cy);
            if (Math.abs(d3 - r) > Math.max(1, r * 1e-3)) return colFall();

            const a0 = Math.atan2(y1 - cy, x1 - cx);
            const a1 = Math.atan2(y2 - cy, x2 - cx);
            const aM = Math.atan2(y3 - cy, x3 - cx);
            const TWO_PI = Math.PI * 2;
            const norm = a => {
                let v = a % TWO_PI;
                if (v < 0) v += TWO_PI;
                return v;
            };
            const from = norm(a0), to = norm(a1), mid = norm(aM);
            const ccwSw = (to - from + TWO_PI) % TWO_PI;
            const cwSw = (from - to + TWO_PI) % TWO_PI;
            const midCcw = (mid - from + TWO_PI) % TWO_PI;
            const midCw = (from - mid + TWO_PI) % TWO_PI;
            const ccwOk = midCcw <= ccwSw + 1e-9;
            const cwOk = midCw <= cwSw + 1e-9;
            let ccw, sweep;
            if (ccwOk && !cwOk) {
                ccw = 1; sweep = ccwSw;
            } else if (cwOk && !ccwOk) {
                ccw = -1; sweep = cwSw;
            } else if (ccwOk && cwOk) {
                if (ccwSw <= cwSw) { ccw = 1; sweep = ccwSw; }
                else { ccw = -1; sweep = cwSw; }
            } else {

                if (midOff > 0) { ccw = 1; sweep = ccwSw; }
                else { ccw = -1; sweep = cwSw; }
            }
            if (sweep < 1e-8) return colFall();

            return {
                mode: 'arc',
                straight: false,
                cx, cy, r: Math.max(r, 1e-3),
                a0, a1, aM, ccw, sweep
            };
        }

        setLightProp(args) {
            this._modifyLightProperty(args, false);
        }
        changeLightProp(args) {
            this._modifyLightProperty(args, true);
        }
        _modifyLightProperty(args, relative) {
            const id = Scratch.Cast.toString(args.ID);
            const prop = Scratch.Cast.toString(args.PROP);
            if (!['x','y','radius','width','height','direction','arc','softness'].includes(prop)) return;
            const value = Number(args.VAL);
            const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
            const updates = [];
            for (const key of ids) {
                const li = this.lights[key];
                if (!li) continue;
                const next = relative ? (Number(li[prop]) || 0) + value : value;
                if (!Number.isFinite(next)) continue;
                updates.push([li, next]);
            }
            for (const [li, next] of updates) {

                if (li.points && Array.isArray(li.points) && (prop === 'x' || prop === 'y' || prop === 'direction')) {
                    li[prop] = next;
                    continue;
                }
                if (li.type === 'segment' && (prop === 'x' || prop === 'y') && !li.points) {
                    const offset = next - li[prop];
                    if (prop === 'x') li.width += offset;
                    else li.height += offset;
                }
                li[prop] = next;
            }
            if (updates.length) this._markDirty();
        }
        setLightXY(args) {
            const x = Number(args.X), y = Number(args.Y);
            const id = Scratch.Cast.toString(args.ID);
            const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
            for (const key of ids) {
                const li = this.lights[key];
                if (!li) continue;

                if (li.points && Array.isArray(li.points)) {
                    li.x = x;
                    li.y = y;
                    continue;
                }
                if (li.type === 'segment') {
                    const dx = x - li.x, dy = y - li.y;
                    li.width += dx; li.height += dy;
                }
                li.x = x; li.y = y;
            }
            if (ids.length) this._markDirty();
        }

        moveLightSteps(args) {
            const steps = Number(args.STEPS);
            const id = Scratch.Cast.toString(args.ID);
            const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
            let changed = false;
            for (const key of ids) {
                const li = this.lights[key];
                if (!li) continue;
                const dir = Number(li.direction) || 0;
                const rad = (90 - dir) * Math.PI / 180;
                const dx = Math.cos(rad) * steps;
                const dy = Math.sin(rad) * steps;
                if (li.points && Array.isArray(li.points)) {
                    li.x = (Number(li.x) || 0) + dx;
                    li.y = (Number(li.y) || 0) + dy;
                } else if (li.type === 'segment') {
                    li.x += dx; li.y += dy;
                    li.width += dx; li.height += dy;
                } else {
                    li.x += dx; li.y += dy;
                }
                changed = true;
            }
            if (changed) this._markDirty();
        }

        getLightPoints(args) {
            const id = Scratch.Cast.toString(args.ID);
            const which = Scratch.Cast.toString(args.WHICH || 'original').toLowerCase();
            const li = this.lights[id];
            if (!li) return '[]';
            if (li.points && Array.isArray(li.points)) {
                const pts = which === 'rendered' ? this._getRenderedPoints(li) : li.points;
                return JSON.stringify(pts.flat());
            }
            if (li.type === 'segment') {
                return JSON.stringify([li.x, li.y, li.width, li.height]);
            }
            return '[]';
        }
        
        setLightColor(args) {
            const id = Scratch.Cast.toString(args.ID);
            const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
            for (const k of ids) {
                if (this.lights[k]) {
                    this.lights[k].color = Scratch.Cast.toString(args.COLOR);
                    this._cacheRGB(this.lights[k], this.lights[k].color);
                }
            }
            if (ids.length) this._markDirty();
        }

        pointLightTowards(args, util) {
            const id = Scratch.Cast.toString(args.ID);
            const point = this._resolvePointTarget(args.SPRITE, util);
            if (!point) return;
            const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
            let changed = false;
            for (const key of ids) {
                const li = this.lights[key];
                if (!li) continue;
                const lx = Number(li.x) || 0;
                const ly = Number(li.y) || 0;
                const dx = point.x - lx;
                const dy = point.y - ly;
                if (dx === 0 && dy === 0) continue;
                li.direction = Math.atan2(dx, dy) * (180 / Math.PI);
                changed = true;
            }
            if (changed) this._markDirty();
        }

        setLightingMode(args) {
            this.lightingMode = Scratch.Cast.toString(args.STATE) === 'fancy';
            this._saveRenderSettings();
            this._markDirty();
        }

        getLightProp(args) {
            const id = Scratch.Cast.toString(args.ID);
            const prop = Scratch.Cast.toString(args.PROP);
            const li = this.lights[id];
            if (!li) return '';
            if (prop === 'graphing mode') {
                if (li.type !== 'graph') return '';
                return li.reading === 'map' ? 'mapped' : 'drawn';
            }
            if (prop === 'color') {
                const value = li.color ?? '';
                return value !== ''
                    ? (isPM ? Color.Type.fromHex(value) : Color.Type.fromHex(value).toString())
                    : '';
            }
            if (prop === 'type') return li.type ?? '';
            if (prop === 'midpoint') {
                if (Array.isArray(li.midpoint) && li.midpoint.length >= 2) {
                    return JSON.stringify([li.midpoint[0], li.midpoint[1]]);
                }
                if (Array.isArray(li.midpointSpec)) return JSON.stringify(li.midpointSpec);
                return li.midpointSpec == null ? 'mid' : String(li.midpointSpec);
            }
            return li[prop] ?? '';
        }

        setLightMidpoint(args) {
            const id = Scratch.Cast.toString(args.ID);
            const ids = id === 'ALL' ? Object.keys(this.lights) : [id];
            let changed = false;
            for (const key of ids) {
                const li = this.lights[key];
                if (!li || !li.points || !Array.isArray(li.points)) continue;
                const prevX = Number(li.x) || 0;
                const prevY = Number(li.y) || 0;
                const prevAx = Number.isFinite(li.anchorX) ? li.anchorX : prevX;
                const prevAy = Number.isFinite(li.anchorY) ? li.anchorY : prevY;
                const ad = Number.isFinite(li.anchorDir) ? li.anchorDir : 0;
                const dAng = (Number(li.direction) || 0) - ad;
                const {c, s} = this._scratchRot(dAng);
                this._applyMidpoint(li, args.MIDPOINT);
                const dax = (Number(li.anchorX) || 0) - prevAx;
                const day = (Number(li.anchorY) || 0) - prevAy;
                li.x = prevX + (dax * c - day * s);
                li.y = prevY + (dax * s + day * c);
                changed = true;
            }
            if (changed) this._markDirty();
        }

        getLightIds() {
            return JSON.stringify(Object.keys(this.lights));
        }

        _getActiveLightLoopFrame(util) {
            const frames = util?.thread?.stackFrames;
            if (!Array.isArray(frames)) return null;
            for (let i = frames.length - 1; i >= 0; i--) {
                const frame = frames[i];
                if (frame?.__lightingLightLoop) return frame;
            }
            return null;
        }

        lightFilterIndex(args, util) {
            return this._getActiveLightLoopFrame(util)?.currentIndex ?? '';
        }

        lightFilterValue(args, util) {
            return this._getActiveLightLoopFrame(util)?.currentValue ?? '';
        }

        forEachLightId(args, util) {
            const frame = util.stackFrame;
            if (!frame.__lightingLightLoop) {
                let ids = Object.keys(this.lights);
                if (Scratch.Cast.toString(args.DIRECTION) === 'backwards') ids = ids.reverse();
                frame.__lightingLightLoop = true;
                frame.lightIds = ids;
                frame.nextIndex = 0;
            }

            if (frame.nextIndex >= frame.lightIds.length) {
                this._activeCompiledLightLoop = null;
                delete frame.__lightingLightLoop;
                delete frame.lightIds;
                delete frame.nextIndex;
                delete frame.currentIndex;
                delete frame.currentValue;
                return;
            }

            frame.currentIndex = frame.nextIndex + 1;
            frame.currentValue = frame.lightIds[frame.nextIndex];
            frame.nextIndex++;
            this._activeCompiledLightLoop = {
                index: frame.currentIndex,
                value: frame.currentValue
            };
            util.startBranch(1, true);
        }

        getLightIdsWithRule(args) {
            return Scratch.Cast.toBoolean(args.RULE) ? Object.keys(this.lights) : [];
        }

        allLightsHint() {
            alert('set the light ID field to "ALL" to apply any change to every light on the scene at once!');
        }

        lightExists(args) {
            return !!this.lights[Scratch.Cast.toString(args.ID)];
        }

        deleteLight(args) {
            delete this.lights[Scratch.Cast.toString(args.ID)];
            this._markDirty();
        }

        deleteLights(args) {
            let ids = args.ARRAY;
            if (!Array.isArray(ids)) {
                try {
                    ids = JSON.parse(Scratch.Cast.toString(ids));
                } catch (e) {
                    return;
                }
            }
            if (!Array.isArray(ids)) return;
            let changed = false;
            for (const value of ids) {
                const id = Scratch.Cast.toString(value);
                if (Object.prototype.hasOwnProperty.call(this.lights, id)) {
                    delete this.lights[id];
                    changed = true;
                }
            }
            if (changed) this._markDirty();
        }

        clearLights() {
            this.lights = Object.create(null);
            this._markDirty();
        }

        lightEnabled(){
            return this.visible
        }

        toggleLight(args) {
            this.visible = (args.STATE === 'show');
            this._markDirty();
        }

        exportSettingsJSON() {
    return JSON.stringify({
        shadowOpacity: this.shadowOpacity,
        bgOpacity: this.bgOpacity,
        ambient: this.ambient,
        bloomAmount: this.bloomAmount,
        bloomRadius: this.bloomRadius,
        bloomThreshold: this.bloomThreshold,
        pixelated: this.pixelated,
        pixelSize: this.pixelSize,
        contrast: this.contrast,
        colorTemp: this.colorTemp,
        volumetric: this.volumetric,
        lightingMode: this.lightingMode,
        fancylightingIntensity: this.fancylightingIntensity,
        fancylightingInnerBrightness: this.fancylightingInnerBrightness,
        resetLightsOnStart: this.resetLightsOnStart,
        renderThread: this.renderThread,
        cameraFollow: this.cameraFollow,
        cameraFollowName: this.cameraFollowName,
        inclusionMode: this.inclusionMode,
        inclusionList: [...this._inclusionList]
    });
}

        importSettingsJSON(args) {
            let data;

            try {
                data = JSON.parse(Scratch.Cast.toString(args.JSON));
            } catch (e) {
                console.warn('[Lighting] Invalid settings JSON:', e);
                return;
            }

            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                console.warn('[Lighting] Settings JSON must be an object.');
                return;
            }

            const number = (key, min, max = Infinity) => {
                if (typeof data[key] === 'number' && Number.isFinite(data[key])) {
                    this[key] = Math.max(min, Math.min(max, data[key]));
                }
            };

            const boolean = key => {
                if (typeof data[key] === 'boolean') {
                    this[key] = data[key];
                }
            };

            number('shadowOpacity', 0, 1);
            number('bgOpacity', 0, 1);
            number('bloomAmount', 0);
            number('bloomRadius', 0, 1);
            number('bloomThreshold', 0, 1);
            number('pixelSize', 1);
            this.pixelSize = Math.round(this.pixelSize);
            number('contrast', 0);
            number('colorTemp', -1, 1);
            number('volumetric', 0, 2);
            number('fancylightingIntensity', 0, 1);
            number('fancylightingInnerBrightness', 0, 2);
            boolean('lightingMode');

            boolean('pixelated');
            boolean('resetLightsOnStart');
            boolean('cameraFollow');

            if (typeof data.ambient === 'string' &&
            /^#[0-9a-fA-F]{6}$/.test(data.ambient)) {
                this.ambient = data.ambient;
                this._ambientRGB = this.hexToRgb(data.ambient);
            }

            if (data.renderThread === 'worker' || data.renderThread === 'main') {
                this.renderThread = data.renderThread;
                this._switchRenderThread(this.renderThread);
            }

            if (typeof data.cameraFollowName === 'string') {
                this.cameraFollowName = data.cameraFollowName;
            }

            if (data.inclusionMode === 'Blacklist' ||
            data.inclusionMode === 'Whitelist') {
                this.inclusionMode = data.inclusionMode;
            }

            if (Array.isArray(data.inclusionList) &&
            data.inclusionList.every(name => typeof name === 'string')) {
                this._inclusionList = [...new Set(data.inclusionList)];
            }

            this._syncCanvasPosition();
            this._saveRenderSettings();
            this._markDirty();
        }

        lightning(args) {
            const x1 = Number(args.X1) || 0;
            const y1 = Number(args.Y1) || 0;
            const x2 = Number(args.X2) || 0;
            const y2 = Number(args.Y2) || 0;
            const length = Math.max(0.001, Math.abs(Number(args.LENGTH) || 1));
            const height = Math.abs(Number(args.HEIGHT) || 0);
            const frequency = Math.max(0.001, Math.abs(Number(args.FREQUENCY) || 1));
            const variation = Math.abs(Number(args.VARIATION) || 0);
            const dx = x2 - x1;
            const dy = y2 - y1;
            const distance = Math.hypot(dx, dy);
            if (distance === 0) return `${x1},${y1}`;
            const nx = -dy / distance;
            const ny = dx / distance;
            const points = [];
            const segments = Math.max(1, Math.ceil(distance / length));
            points.push([x1, y1]);
            let offset = 0;
            for (let i = 1; i < segments; i++) {
                const t = i / segments;
                const heightChange = (Math.random() * 2 - 1) * variation;
                offset += (Math.random() * 2 - 1) * height / frequency;
                offset = Math.max(-height, Math.min(height, offset + heightChange));
                const px = x1 + dx * t + nx * offset;
                const py = y1 + dy * t + ny * offset;
                points.push([px, py]);
            } points.push([x2, y2]); return '[' + points.flat().join(',') + ']';
        }

        _graph(input, start, end) {
            let coords;
            try { coords = JSON.parse(String(input)); }
            catch (_) { return '[]'; }
            if (!Array.isArray(coords) || coords.length % 2 ||
            !coords.every(v => typeof v === 'number' && Number.isFinite(v))) {
                return '[]';
            }
            const same = (p,q) => p.x === q.x && p.y === q.y;
            const points = [];
            const add = p => { if (!points.some(q => same(p,q))) points.push(p); };
            for (let i=0;i<coords.length;i+=2) {
                const p={x:coords[i],y:coords[i+1]};
                if (start && same(p,start) && !same(start,end)) continue;
                add(p);
            }
            if (end) add(end);

            const orientation = (a,b,c) => {
                const v=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
                const magnitude=Math.abs((b.x-a.x)*(c.y-a.y))+
                Math.abs((b.y-a.y)*(c.x-a.x));
                const tol=Number.EPSILON*16*magnitude;
                return v > tol ? 1 : v < -tol ? -1 : 0;
            };
            const between = (a,b,p) =>
            p.x >= Math.min(a.x,b.x) && p.x <= Math.max(a.x,b.x) &&
            p.y >= Math.min(a.y,b.y) && p.y <= Math.max(a.y,b.y);
            const on = (a,b,p) => orientation(a,b,p)===0 && between(a,b,p);
            const inside = (a,b,p) => on(a,b,p) && !same(p,a) && !same(p,b);
            const conflict = (a,b,c,d) => {
                if (inside(a,b,c) || inside(a,b,d) || inside(c,d,a) || inside(c,d,b)) return true;
                const o1=orientation(a,b,c),o2=orientation(a,b,d);
                const o3=orientation(c,d,a),o4=orientation(c,d,b);
                return o1*o2<0 && o3*o4<0;
            };
            const candidates=[];
            for(let i=0;i<points.length;i++) for(let j=i+1;j<points.length;j++) {
                const a=points[i],b=points[j];
                if (points.some((p,k) => k!==i && k!==j && inside(a,b,p))) continue;
                if (start && !same(start,end) && conflict(a,b,start,end)) continue;
                candidates.push({i,j,d:Math.hypot(a.x-b.x,a.y-b.y)});
            }
            candidates.sort((a,b)=>a.d-b.d || a.i-b.i || a.j-b.j);
            const chosen=[];
            for(const e of candidates) {
                if(chosen.every(f=>!conflict(points[e.i],points[e.j],points[f.i],points[f.j])))
                chosen.push(e);
            }
            const result=[];
            if(start && !same(start,end)) result.push(start.x,start.y,end.x,end.y);
            for(const e of chosen) {
                const a=points[e.i],b=points[e.j];
                result.push(a.x,a.y,b.x,b.y);
            }
            return JSON.stringify(result);
        }

        planar(args) { return this._graph(args.POINTS,null,null); }

        planarSegment(args) {
            const number = key => {
                const n=Number(args[key]);
                if(!Number.isFinite(n)) return '[]';
                return n;
            };
            const start={x:number('X1'),y:number('Y1')};
            const end={x:number('X2'),y:number('Y2')};
            return this._graph(args.POINTS,start,end);
        }

        setColorEffect(args) {
            const color = Color.Type.fromHex(args.COLOR);
            const rawEffect = Number(args.EFFECT);
            const effect = Number.isFinite(rawEffect)
            ? ((rawEffect % 200) + 200) % 200 : 0;
            if (effect !== 0) {
                if (color.v < 0.055) {color.h = 0; color.s = 1; color.v = 0.055}
                else if (color.s < 0.09) {color.h = 0; color.s = 0.09}
                const hueShift = effect * 1.8;
                color.h = (color.h + hueShift) % 360;
            } return isPM ? color : color.toString();
        }

        setColorHue(args) {
            const color = Color.Type.fromHex(args.COLOR);
            const h = Number(args.H);
            if (Number.isFinite(h)) {color.h = ((h % 100) + 100) % 100 * 3.6}
            return isPM ? color : color.toString();
        }

        setColorSaturation(args) {
            const color = Color.Type.fromHex(args.COLOR);
            const s = Number(args.S);
            if (Number.isFinite(s)) {color.s = Math.max(0, Math.min(1, s / 100))}
            return isPM ? color : color.toString();
        }

        setColorBrightness(args) {
            const color = Color.Type.fromHex(args.COLOR);
            const b = Number(args.B);
            if (Number.isFinite(b)) {color.v = Math.max(0, Math.min(1, b / 100))}
            return isPM ? color : color.toString();
        }

} Scratch.extensions.register(new LightExtension());
})(Scratch);
