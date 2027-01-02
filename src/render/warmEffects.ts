import type { Renderer } from 'pixi.js';
import { geometryShader } from './overviewMesh';
import { fireShader } from './fireMesh';
import { waterShader } from './waterSurface';

const prepared = new WeakSet<WebGLRenderingContext>();

// First link of the turbulence shader can take seconds on ANGLE. Begin
// the programs together while the town loads, before the player can hit
// the first bottle or tank. Keep the actual geometry and buffers lazy.
export function prepareEffects(device: Renderer) {
  if (!device || !('gl' in device) || !device.gl?.createProgram) return;
  const gl = device.gl;
  if (prepared.has(gl)) return;
  prepared.add(gl);
  const effects = [fireShader(), waterShader()];
  // Each input layout has its own vertex program. Compile the paged
  // variant here too so a short burst never links it on the first draw.
  if (device.context?.webGLVersion === 2 && 'texStorage2D' in gl) {
    effects.push(geometryShader(), geometryShader(undefined, undefined, false));
  }
  const jobs: WebGLProgram[] = [];
  if (gl.getExtension('KHR_parallel_shader_compile')) {
    for (const effect of effects) {
      const src = effect.glProgram;
      if (!src?.vertex || !src.fragment) continue;
      const program = gl.createProgram();
      if (!program) continue;
      jobs.push(program);
      for (const type of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]) {
        const part = gl.createShader(type);
        if (!part) continue;
        gl.shaderSource(part, type === gl.VERTEX_SHADER ? src.vertex : src.fragment);
        gl.compileShader(part);
        gl.attachShader(program, part);
        gl.deleteShader(part);
      }
      gl.linkProgram(program);
    }
    gl.flush();
  }
  // Prime Pixi's own program cache after map generation. This is also
  // the synchronous path on drivers without background compilation.
  return () => {
    if (!gl.isContextLost()) {
      for (const s of effects) device.shader.bind(s, true);
      device.shader.resetState();
    }
    for (const p of jobs) gl.deleteProgram(p);
    for (const s of effects) s.destroy(false);
  };
}
