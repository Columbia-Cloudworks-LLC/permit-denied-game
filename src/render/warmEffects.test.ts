import { Shader, type WebGLRenderer } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { GeometryPoses } from './geometryPoses';

afterEach(() => vi.restoreAllMocks());

it('primes both collapse mesh layouts, once per WebGL 2 context', async () => {
  const { prepareEffects } = await import('./warmEffects');
  const programs: unknown[] = [];
  const device = (webGLVersion: number) => ({
    gl: { createProgram() {}, texStorage2D() {}, getExtension(){return null}, isContextLost(){return false} },
    context: { webGLVersion },
    shader: { bind(shader:unknown, skip:boolean) { expect(skip).toBe(true); programs.push(shader); }, resetState() {} },
  }) as unknown as WebGLRenderer;
  const create = vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const gl = device(2);
  const finish = prepareEffects(gl);
  expect(programs).toHaveLength(0);
  finish!();
  expect(programs).toHaveLength(4);
  expect(prepareEffects(gl)).toBeUndefined();
  const { geometryShader } = await import('./overviewMesh');
  const poses = new GeometryPoses();
  geometryShader(poses.source).destroy();
  const source = (i: number) => (create.mock.calls[i][0] as { gl?: unknown }).gl;
  expect(source(2)).toMatchObject({vertex:expect.stringContaining('uPoses')});
  geometryShader(poses.source, undefined, false).destroy();
  expect(source(2)).toEqual(source(4));
  expect(source(3)).toEqual(source(5));
  expect(source(3)).not.toEqual(source(2));
  poses.source.destroy();
  prepareEffects(device(1))!();
  expect(programs).toHaveLength(6);
});
