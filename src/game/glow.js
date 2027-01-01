// 泛光：把超過正常亮度的部分（車燈、太陽）縮小、模糊再疊回去。只在高畫質使用。
import * as THREE from 'three';
import { light } from './mood.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader, fragmentShader: `varying vec2 vUv;\nuniform sampler2D map;\n${fragmentShader}`, uniforms: { map: { value: null }, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const LEVELS = 6;

export class Glow {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    // 標成 XR 目標後，three.js 會在畫進來時就做色調映射，天空、霧和標線的顏色才會和低畫質完全一樣
    this.target.isXRRenderTarget = true;
    this.target.texture.colorSpace = THREE.LinearSRGBColorSpace;
    this.levels = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.wet = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.scene = new THREE.Scene();
    this.camera = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    const four = 'vec3 four(vec2 o) { return (texture2D(map, vUv + o).rgb + texture2D(map, vUv - o).rgb + texture2D(map, vUv + vec2(o.x, -o.y)).rgb + texture2D(map, vUv + vec2(-o.x, o.y)).rgb) * 0.25; }';
    this.bright = pass(`uniform vec2 texel;\n${four}\nvoid main() { vec3 c = min(four(texel), vec3(12.0)); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(0.96, 1.25, m), 1.0); }`, { texel: { value: new THREE.Vector2() } });
    this.down = pass(`uniform vec2 texel;\n${four}\nvoid main() { gl_FragColor = vec4(four(texel) * 0.6 + four(texel * 2.0) * 0.4, 1.0); }`, { texel: { value: new THREE.Vector2() } });
    this.up = pass(`uniform vec2 texel; uniform float amount;\n${four}\nvoid main() { gl_FragColor = vec4((four(texel) * 0.5 + four(vec2(texel.x * 1.5, 0.0)) * 0.25 + four(vec2(0.0, texel.y * 1.5)) * 0.25) * amount, 1.0); }`, { texel: { value: new THREE.Vector2() }, amount: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    // 濕地面倒影用的小圖：只留招牌、店面和燈這些亮的地方，上下糊開一點
    this.puddle = pass(`uniform vec2 texel;\n${four}\nvoid main() { vec3 c = (four(texel * 1.5) * 2.0 + four(vec2(texel.x, texel.y * 7.0)) + four(vec2(texel.x * 2.0, texel.y * 14.0))) * 0.25; c = min(c, vec3(3.0)); gl_FragColor = vec4(c * smoothstep(0.1, 0.6, max(c.r, max(c.g, c.b))), 1.0); }`, { texel: { value: new THREE.Vector2() } });
    this.final = pass(`uniform sampler2D glow; uniform float strength;
void main() {
  vec3 c = texture2D(map, vUv).rgb + texture2D(glow, vUv).rgb * strength;
  c = clamp(c, 0.0, 1.0);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`, { glow: { value: null }, strength: { value: 0.55 } });
  }

  setSize(width, height) {
    if (this.target.width === width && this.target.height === height) return;
    this.target.setSize(width, height);
    this.wet.setSize(Math.max(2, width >> 2), Math.max(2, height >> 2));
    this.levels.forEach((l, i) => l.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
  }

  #draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  // wet：地面倒影的強度，0 就不算
  render(scene, camera, wet = 0) {
    const { renderer, target, levels, bright, down, up, final } = this;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.setSize(size.x, size.y);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    light.wetMirror.value = 0;
    const info = { ...renderer.info.render };
    const { autoClear } = renderer;
    renderer.autoClear = false;
    const from = (material, source) => { material.uniforms.map.value = source.texture; material.uniforms.texel?.value.set(1 / source.width, 1 / source.height); return material; };
    this.#draw(from(bright, target), levels[0]);
    // 下雨的夜裡留一份給下一格的地面當倒影
    if (wet > 0) {
      this.#draw(from(this.puddle, target), this.wet);
      light.wetMap.value = this.wet.texture;
      light.wetView.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      light.wetMirror.value = wet;
    }
    for (let i = 1; i < LEVELS; i++) this.#draw(from(down, levels[i - 1]), levels[i]);
    for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.amount.value = i > 3 ? 0.6 : 0.85; this.#draw(from(up, levels[i]), levels[i - 1]); }
    final.uniforms.glow.value = levels[0].texture;
    this.#draw(from(final, target), null);
    renderer.autoClear = autoClear;
    Object.assign(renderer.info.render, { calls: info.calls, triangles: info.triangles }); // 只回報場景本身
  }

  dispose() { light.wetMirror.value = 0; for (const t of [this.target, this.wet, ...this.levels]) t.dispose(); }
}
