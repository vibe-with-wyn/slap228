import type {
  GritType,
  MaterialType,
  StickerConfig,
  SubstrateType,
} from "@/presets/types";
import {
  renderTypographyPass,
  type RenderPassOptions,
} from "./typographyPass";

/**
 * Returns true only when the WebGL2 fragment shader adds a visible effect
 * (chrome/gold/holo ink, holographic substrate, grit FX, or glossy specular).
 * Flat styles bypass WebGL2 completely for instant 2D blits.
 */
export function needsShaderPass(config: StickerConfig): boolean {
  if (
    config.material === "chrome" ||
    config.material === "gold" ||
    config.material === "holoInk"
  ) {
    return true;
  }
  if (config.substrate === "holo") {
    return true;
  }
  if (config.grit !== "none" && config.gritIntensity > 1) return true;
  if (config.chromeGloss > 35 && config.material !== "ransom") return true;
  return false;
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[6] = vec2[6](
  vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0),
  vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uComposite;
uniform sampler2D uFaceMask;
uniform sampler2D uSubMask;
uniform vec2 uRes;
uniform vec2 uLight;        // Pointer / tilt normalized (-1..1)
uniform int uMaterial;      // 0:solid 1:grad 2:chrome 3:gold 4:airbrush 5:holoInk 6:ransom
uniform int uSubstrate;     // 0:diecut 1:label228 2:eggshell 3:holo 4:clear
uniform int uGrit;          // 0:none 1:xerox 2:halftone 3:vhs 4:weathered
uniform float uGritAmt;     // 0..1
uniform float uGloss;       // 0..1

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// 4-tap bevel normal estimation using pre-smoothed height map packed in uFaceMask.g
// (13x fewer texture fetches per pixel than multi-ring blur in the fragment shader)
vec3 estimateBevelNormal(vec2 uv, vec2 px) {
  float stepR = 4.5;
  float hL = texture(uFaceMask, uv - vec2(stepR, 0.0) * px).g;
  float hR = texture(uFaceMask, uv + vec2(stepR, 0.0) * px).g;
  float hD = texture(uFaceMask, uv - vec2(0.0, stepR) * px).g;
  float hU = texture(uFaceMask, uv + vec2(0.0, stepR) * px).g;
  return normalize(vec3((hL - hR) * 4.6, (hD - hU) * 4.6, 0.42));
}

vec3 liquidChromeEnv(vec3 n, vec2 light, vec2 uv) {
  // Dramatic studio sky-horizon-ground reflection ramp for genuine Y2K liquid chrome
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 refl = reflect(-viewDir, n);
  float curveBias = (0.5 - uv.y) * 1.85;
  float liquidWave = sin(uv.x * 9.0 + refl.x * 3.4 + light.x * 2.8) * 0.16;
  float y = refl.y * 0.78 + curveBias + light.y * 0.34 + liquidWave;

  // High-contrast molten metal studio environment bands
  vec3 obsidian = vec3(0.05, 0.07, 0.13);
  vec3 steelBlue = vec3(0.32, 0.40, 0.56);
  vec3 silverMid = vec3(0.76, 0.82, 0.92);
  vec3 hotWhite = vec3(0.98, 0.99, 1.0);
  vec3 cyberTint = vec3(0.66, 0.80, 1.0);

  vec3 col = mix(steelBlue, silverMid, smoothstep(-0.85, -0.26, y));
  col = mix(col, obsidian, smoothstep(-0.22, -0.02, y));
  col = mix(col, hotWhite, smoothstep(0.01, 0.14, y));
  col = mix(col, cyberTint, smoothstep(0.28, 0.65, y));
  col = mix(col, obsidian * 1.4, smoothstep(0.68, 0.95, y));

  // Moving studio softbox specular highlights
  vec3 lDir1 = normalize(vec3(light.x * 0.95 - 0.32, light.y * 0.85 + 0.52, 0.78));
  vec3 lDir2 = normalize(vec3(-light.x * 0.75 + 0.48, -light.y * 0.55 - 0.38, 0.65));
  float spec1 = pow(max(dot(n, lDir1), 0.0), 28.0);
  float spec2 = pow(max(dot(n, lDir2), 0.0), 16.0);
  col += vec3(1.0) * spec1 * 0.9;
  col += vec3(0.72, 0.84, 1.0) * spec2 * 0.36;

  // Crisp Fresnel chrome edge rim
  float fresnel = pow(1.0 - max(n.z, 0.0), 2.2);
  col += vec3(0.92, 0.96, 1.0) * fresnel * 0.48;
  return clamp(col, 0.0, 1.0);
}

vec3 metallicGoldEnv(vec3 n, vec2 light, vec2 uv) {
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 refl = reflect(-viewDir, n);
  float curveBias = (0.5 - uv.y) * 1.7;
  float liquidWave = sin(uv.x * 7.5 + refl.x * 2.8 + light.x * 2.2) * 0.13;
  float y = refl.y * 0.75 + curveBias + light.y * 0.32 + liquidWave;

  vec3 deepBronze = vec3(0.16, 0.07, 0.01);
  vec3 warmGold = vec3(0.82, 0.52, 0.07);
  vec3 brightGold = vec3(1.0, 0.86, 0.32);
  vec3 champagne = vec3(1.0, 0.98, 0.86);

  vec3 col = mix(warmGold, brightGold, smoothstep(-0.82, -0.25, y));
  col = mix(col, deepBronze, smoothstep(-0.20, -0.02, y));
  col = mix(col, champagne, smoothstep(0.01, 0.15, y));
  col = mix(col, warmGold, smoothstep(0.32, 0.72, y));

  vec3 lDir = normalize(vec3(light.x * 0.85 - 0.25, light.y * 0.75 + 0.58, 0.82));
  float spec = pow(max(dot(n, lDir), 0.0), 30.0);
  col += champagne * spec * 1.0;

  // Pen & Pixel diamond micro-glint
  float glint = step(0.99, hash21(floor(uv * uRes * 0.35))) * max(spec, 0.28);
  col += vec3(1.0) * glint * 0.7;

  return clamp(col, 0.0, 1.0);
}

vec3 rainbowDiffraction(float phase) {
  return 0.5 + 0.5 * cos(6.28318 * (phase + vec3(0.0, 0.33, 0.67)));
}

void main() {
  // Flip Y because HTML canvas origin is top-left while WebGL texture Y is bottom-up
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 px = 1.0 / uRes;

  vec4 base = texture(uComposite, uv);
  float faceA = texture(uFaceMask, uv).r;
  float subA = texture(uSubMask, uv).a;

  // VHS glitch UV displacement applied before sampling composite when active
  if (uGrit == 3 && uGritAmt > 0.01) {
    float wave = sin(uv.y * 55.0 + uLight.x * 6.0) * 0.0025 * uGritAmt;
    float tear = step(0.92, hash21(vec2(floor(uv.y * 28.0), 1.7))) * 0.009 * uGritAmt;
    vec2 gUv = uv + vec2(wave + tear, 0.0);
    float shift = 0.0045 * uGritAmt;
    float r = texture(uComposite, gUv + vec2(shift, 0.0)).r;
    float g = texture(uComposite, gUv).g;
    float b = texture(uComposite, gUv - vec2(shift, 0.0)).b;
    float a = max(
      texture(uComposite, gUv).a,
      max(texture(uComposite, gUv + vec2(shift, 0.0)).a, texture(uComposite, gUv - vec2(shift, 0.0)).a)
    );
    base = vec4(r, g, b, a);
    faceA = texture(uFaceMask, gUv).r;
    subA = texture(uSubMask, gUv).a;
  }

  if (base.a < 0.005) {
    outColor = vec4(0.0);
    return;
  }

  vec3 col = base.rgb;

  // 1. Live WebGL2 3D Material Shading on Typography Face
  if (faceA > 0.05) {
    if (uMaterial == 2) {
      // Liquid Chrome MatCap
      vec3 n = estimateBevelNormal(uv, px);
      vec3 chrome = liquidChromeEnv(n, uLight, uv);
      col = mix(col, chrome, faceA * (0.55 + 0.45 * uGloss));
    } else if (uMaterial == 3) {
      // Metallic Gold Bling
      vec3 n = estimateBevelNormal(uv, px);
      vec3 gold = metallicGoldEnv(n, uLight, uv);
      col = mix(col, gold, faceA * (0.45 + 0.55 * uGloss));
    } else if (uMaterial == 5) {
      // Iridescent Holo Ink
      vec3 n = estimateBevelNormal(uv, px);
      float phase = uv.x * 1.4 + uv.y * 0.8 + dot(n.xy, uLight) * 0.65 + uLight.x * 0.45;
      vec3 holo = mix(col, rainbowDiffraction(phase), 0.52);
      vec3 lDir = normalize(vec3(uLight.x - 0.2, uLight.y + 0.5, 0.85));
      float spec = pow(max(dot(n, lDir), 0.0), 22.0);
      holo += vec3(1.0) * spec * 0.55 * uGloss;
      col = mix(col, holo, faceA);
    } else if (uGloss > 0.35 && uMaterial != 6) {
      // Subtle glossy vinyl specular coat on bright styles
      vec3 n = estimateBevelNormal(uv, px);
      vec3 lDir = normalize(vec3(uLight.x - 0.3, uLight.y + 0.5, 0.9));
      float spec = pow(max(dot(n, lDir), 0.0), 24.0);
      col += vec3(1.0) * spec * 0.24 * uGloss * faceA;
    }
  }

  // 2. Holographic Prismatic Foil Vinyl Substrate Overlay
  if (uSubstrate == 3 && subA > 0.1) {
    float diag = uv.x * 1.9 + uv.y * 1.15;
    float wave = sin((uv.x - uv.y) * 18.0 + uLight.x * 5.0) * 0.08;
    float phase = diag + wave + uLight.x * 0.55 + uLight.y * 0.35;
    vec3 prism = rainbowDiffraction(phase);
    float microLine = 0.85 + 0.15 * sin((uv.x + uv.y) * uRes.x * 0.42);
    float foilMask = subA * (1.0 - faceA * 0.55);
    col = mix(col, col * 0.58 + prism * 0.56 * microLine, foilMask * 0.72);
    // Moving foil flash band
    float flash = exp(-pow((diag - 1.35 - uLight.x * 0.85) * 4.5, 2.0));
    col += vec3(1.0, 0.98, 1.0) * flash * 0.35 * subA;
  }

  // 3. Post-FX Grit Shaders (Xerox / Halftone / VHS Scanlines / Weathered)
  if (uGrit == 1 && uGritAmt > 0.01) {
    // Xerox photocopier toner grain
    float n1 = hash21(floor(uv * uRes * 0.7));
    float n2 = hash21(floor(uv * uRes * 0.25) + 17.3);
    float grain = (n1 * 0.65 + n2 * 0.35) - 0.5;
    col = clamp(col + grain * 0.34 * uGritAmt, 0.0, 1.0);
    // Subtle photocopier contrast punch
    col = mix(col, smoothstep(0.08, 0.92, col), 0.42 * uGritAmt);
  } else if (uGrit == 2 && uGritAmt > 0.01) {
    // Rotated 45-deg printmaker halftone dot screen
    float angle = 0.785398;
    mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
    vec2 cell = rot * (uv * uRes) / 6.5;
    vec2 frac = fract(cell) - 0.5;
    float dist = length(frac);
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float dotMask = smoothstep(0.38, 0.46, dist + lum * 0.32);
    col = mix(col, col * (0.68 + 0.32 * dotMask), 0.78 * uGritAmt);
  } else if (uGrit == 3 && uGritAmt > 0.01) {
    // CRT scanlines on VHS glitch
    float scan = 0.86 + 0.14 * sin(uv.y * uRes.y * 1.15);
    col *= mix(1.0, scan, 0.75 * uGritAmt);
  } else if (uGrit == 4 && uGritAmt > 0.01) {
    // Weathered street vinyl scuffs and matte paper tooth
    float tooth = (hash21(floor(uv * uRes * 0.85)) - 0.5) * 0.14 * uGritAmt;
    float scuffSeed = hash21(vec2(floor((uv.x * 1.8 + uv.y * 0.4) * 32.0), 4.1));
    float scuff = step(0.955, scuffSeed) * 0.22 * uGritAmt;
    col = clamp(col + tooth + vec3(scuff), 0.0, 1.0);
  }

  outColor = vec4(col, base.a);
}
`;

const MATERIAL_INDEX: Record<MaterialType, number> = {
  solid: 0,
  gradient: 1,
  chrome: 2,
  gold: 3,
  airbrush: 4,
  holoInk: 5,
  ransom: 6,
};

const SUBSTRATE_INDEX: Record<SubstrateType, number> = {
  diecut: 0,
  label228: 1,
  eggshell: 2,
  holo: 3,
  clear: 4,
  "street-plate": 0,
  "crate-stack": 0,
  "hot-strip": 0,
  "corp-oval": 0,
  "cloud-puff": 0,
  "daisy-ring": 0,
  "vinyl-square": 0,
};

const GRIT_INDEX: Record<GritType, number> = {
  none: 0,
  xerox: 1,
  halftone: 2,
  vhs: 3,
  weathered: 4,
};

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Failed to create WebGL2 shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${log}`);
  }
  return shader;
}

function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

/**
 * Single shared offscreen WebGL2 shader renderer.
 * Prevents hitting browser WebGL context limits when rendering 16+ live cards
 * on the homepage while driving 120fps pointer-reactive shaders in the Studio.
 */
class SharedWebGLStickerEngine {
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texComposite: WebGLTexture | null = null;
  private texFaceMask: WebGLTexture | null = null;
  private texSubMask: WebGLTexture | null = null;
  private locations: Record<string, WebGLUniformLocation | null> = {};
  private failed = false;
  private contextLost = false;

  // GPU texture version cache: avoids re-uploading 11+ MB on Studio pointermove
  // while still uploading fresh pixels when pooled canvases are rewritten.
  private lastPassVersion = -1;
  private lastW = 0;
  private lastH = 0;

  private resetContextHandles() {
    this.gl = null;
    this.program = null;
    this.texComposite = null;
    this.texFaceMask = null;
    this.texSubMask = null;
    this.locations = {};
    this.lastPassVersion = -1;
    this.lastW = 0;
    this.lastH = 0;
  }

  /**
   * Shrinks oversized WebGL2 backing buffers allocated during 300 DPI exports
   * so idle tabs do not pin multi-megabyte GPU surfaces.
   */
  public releaseOversizedBuffer(maxKeepPx = 1900): void {
    if (
      this.canvas &&
      (this.canvas.width > maxKeepPx || this.canvas.height > maxKeepPx)
    ) {
      this.canvas.width = 1;
      this.canvas.height = 1;
      this.lastW = 0;
      this.lastH = 0;
      this.lastPassVersion = -1;
    }
  }

  private ensureInit(): boolean {
    if (this.failed || this.contextLost) return false;
    if (this.gl && this.gl.isContextLost()) {
      this.contextLost = true;
      this.resetContextHandles();
      return false;
    }
    if (this.gl && this.program) return true;
    if (typeof document === "undefined") return false;

    try {
      const canvas = this.canvas ?? document.createElement("canvas");
      if (!this.canvas) {
        canvas.addEventListener("webglcontextlost", (e) => {
          e.preventDefault();
          this.contextLost = true;
          this.resetContextHandles();
        });
        canvas.addEventListener("webglcontextrestored", () => {
          this.contextLost = false;
          this.resetContextHandles();
        });
      }
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        antialias: true,
      });
      if (!gl || gl.isContextLost()) {
        if (!gl) this.failed = true;
        return false;
      }

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) || "Program link failed");
      }

      gl.deleteShader(vs);
      gl.deleteShader(fs);

      this.canvas = canvas;
      this.gl = gl;
      this.program = prog;
      this.texComposite = createTexture(gl);
      this.texFaceMask = createTexture(gl);
      this.texSubMask = createTexture(gl);

      const uniforms = [
        "uComposite",
        "uFaceMask",
        "uSubMask",
        "uRes",
        "uLight",
        "uMaterial",
        "uSubstrate",
        "uGrit",
        "uGritAmt",
        "uGloss",
      ];
      for (const name of uniforms) {
        this.locations[name] = gl.getUniformLocation(prog, name);
      }

      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  /**
   * Renders a StickerConfig into a target 2D canvas using our WebGL2 shader
   * pipeline, skipping GPU shading automatically for flat styles.
   */
  public renderToCanvas(
    target: HTMLCanvasElement,
    config: StickerConfig,
    width: number,
    height: number,
    lightX = 0.2,
    lightY = 0.25,
    options?: RenderPassOptions
  ) {
    const pass = renderTypographyPass(config, width, height, options);
    this.shadePassToCanvas(
      target,
      pass.compositeCanvas,
      pass.faceMaskCanvas,
      pass.substrateMaskCanvas,
      config,
      width,
      height,
      lightX,
      lightY,
      pass.passVersion
    );
    return pass;
  }

  /**
   * Re-runs ONLY the WebGL2 GPU fragment shader using cached GPU textures
   * (zero typography re-layout and zero texImage2D re-uploads on pointermove!).
   */
  public shadePassToCanvas(
    target: HTMLCanvasElement,
    compositeCanvas: HTMLCanvasElement,
    faceMaskCanvas: HTMLCanvasElement,
    substrateMaskCanvas: HTMLCanvasElement,
    config: StickerConfig,
    width: number,
    height: number,
    lightX = 0.2,
    lightY = 0.25,
    passVersion?: number
  ) {
    if (target.width !== width) target.width = width;
    if (target.height !== height) target.height = height;
    const tCtx = target.getContext("2d")!;
    tCtx.clearRect(0, 0, width, height);

    if (
      !needsShaderPass(config) ||
      !this.ensureInit() ||
      !this.gl ||
      !this.canvas ||
      !this.program
    ) {
      tCtx.drawImage(compositeCanvas, 0, 0, width, height);
      return;
    }

    const gl = this.gl;
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.program);

    const bindAndUpload = (
      unit: number,
      tex: WebGLTexture,
      source: HTMLCanvasElement,
      uniformName: string,
      needsUpload: boolean
    ) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (needsUpload) {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          source
        );
      }
      gl.uniform1i(this.locations[uniformName], unit);
    };

    const samePass =
      passVersion !== undefined &&
      this.lastPassVersion === passVersion &&
      this.lastW === width &&
      this.lastH === height;

    bindAndUpload(0, this.texComposite!, compositeCanvas, "uComposite", !samePass);
    bindAndUpload(1, this.texFaceMask!, faceMaskCanvas, "uFaceMask", !samePass);
    bindAndUpload(2, this.texSubMask!, substrateMaskCanvas, "uSubMask", !samePass);

    if (!samePass) {
      this.lastPassVersion = passVersion ?? -1;
      this.lastW = width;
      this.lastH = height;
    }

    gl.uniform2f(this.locations.uRes, width, height);
    gl.uniform2f(this.locations.uLight, lightX, lightY);
    gl.uniform1i(this.locations.uMaterial, MATERIAL_INDEX[config.material] ?? 0);
    gl.uniform1i(
      this.locations.uSubstrate,
      SUBSTRATE_INDEX[config.substrate] ?? 0
    );
    gl.uniform1i(this.locations.uGrit, GRIT_INDEX[config.grit] ?? 0);
    gl.uniform1f(this.locations.uGritAmt, config.gritIntensity / 100);
    gl.uniform1f(this.locations.uGloss, config.chromeGloss / 100);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    tCtx.drawImage(this.canvas, 0, 0, width, height);
  }
}

export const sharedStickerEngine = new SharedWebGLStickerEngine();
