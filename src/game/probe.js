// 即時反射：在玩家的車旁邊拍六個方向，每幀拍一面，輪完一圈就換成新的反射圖。
// 車漆和玻璃會映出經過的街屋、行道樹和天空，周圍的顏色也會染到車身上。只在高畫質使用。
import * as THREE from 'three';

export class Probe {
  constructor(renderer, scene, sky) {
    Object.assign(this, { renderer, scene, sky, face: 0, ready: false });
    this.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
    this.rig = new THREE.CubeCamera(0.4, 260, this.cube);
    this.rig.coordinateSystem = renderer.coordinateSystem;
    this.rig.updateCoordinateSystem();
    scene.add(this.rig);
    this.maker = new THREE.PMREMGenerator(renderer);
    this.result = null;
  }

  // 每幀做一小步。hide 是拍攝時要先藏起來的物件
  step(position, hide) {
    const { renderer, rig, cube } = this;
    if (this.face === 6) {
      this.result = this.maker.fromCubemap(cube.texture, this.result);
      this.face = 0;
      const first = !this.ready;
      this.ready = true;
      return first ? this.result.texture : null;
    }
    if (this.face === 0) { rig.position.copy(position).setY(position.y + 0.9); rig.updateMatrixWorld(true); }
    const { visible } = hide;
    const { autoUpdate } = renderer.shadowMap;
    hide.visible = false;
    renderer.shadowMap.autoUpdate = false;
    this.sky.material.uniforms.hdr.value = 1;
    renderer.setRenderTarget(cube, this.face);
    renderer.render(this.scene, rig.children[this.face]);
    renderer.setRenderTarget(null);
    this.sky.material.uniforms.hdr.value = 0;
    renderer.shadowMap.autoUpdate = autoUpdate;
    hide.visible = visible;
    this.face += 1;
    return null;
  }
}
