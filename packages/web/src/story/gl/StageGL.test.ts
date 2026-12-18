import { describe, expect, it, vi } from 'vitest';
import { GL_DEFAULTS } from '../engine/types.js';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockRenderer {
    setPixelRatio = vi.fn();
    setClearColor = vi.fn();
    setSize = vi.fn();
    dispose = vi.fn();
    render = vi.fn();
    getSize = vi.fn(() => new actual.Vector2(1280, 720));
    getPixelRatio = vi.fn(() => 1);
    getDrawingBufferSize = vi.fn(() => new actual.Vector2(1280, 720));
    getContext = vi.fn(() => ({}));
  }
  class MockPMREM {
    fromScene = vi.fn(() => ({ texture: {}, dispose: vi.fn() }));
    dispose = vi.fn();
  }
  return {
    ...actual,
    WebGLRenderer: MockRenderer,
    PMREMGenerator: MockPMREM,
  };
});

vi.mock('three/examples/jsm/environments/RoomEnvironment.js', () => ({
  RoomEnvironment: class {},
}));

vi.mock('three/examples/jsm/postprocessing/EffectComposer.js', () => ({
  EffectComposer: class {
    addPass = vi.fn();
    setSize = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  },
}));

vi.mock('three/examples/jsm/postprocessing/RenderPass.js', () => ({
  RenderPass: class {},
}));

vi.mock('three/examples/jsm/postprocessing/UnrealBloomPass.js', () => ({
  UnrealBloomPass: class {
    strength = 0.45;
    setSize = vi.fn();
  },
}));

vi.mock('three/examples/jsm/postprocessing/OutputPass.js', () => ({
  OutputPass: class {},
}));

describe('StageGL WebGL engine lifecycle', () => {
  it('initializes aperture, particle swarm, laser beams, renders frames, resizes, and disposes cleanly', async () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = disconnect;
      },
    );
    vi.stubGlobal('window', {
      devicePixelRatio: 2,
      innerWidth: 1440,
      innerHeight: 900,
    });

    const { StageGL } = await import('./StageGL.js');
    const canvas = { clientWidth: 1280, clientHeight: 720 } as unknown as HTMLCanvasElement;
    const stage = new StageGL(canvas);

    expect(observe).toHaveBeenCalledWith(canvas);
    stage.setPointer(0.25, -0.35);
    stage.resize();
    stage.render({ ...GL_DEFAULTS, scatter: 0.7, vortex: 0.3, dissolve: 0.25 }, 0.016);
    stage.dispose();
    stage.resize();
    stage.render(GL_DEFAULTS, 0.016);
    expect(disconnect).toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
