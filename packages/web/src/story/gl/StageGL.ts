import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GLState } from '../engine/types';
import { buildMorphSwarmBuffers, PROCEDURAL_TURB_GLSL } from './geometry';

function createOrbitAperture(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);

  const ringGeo = new THREE.TorusGeometry(1.25, 0.28, 60, 180);
  const dissolveUni = { value: 0 };

  const ringMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1d6fa5'),
    emissive: new THREE.Color('#092756'),
    emissiveIntensity: 0.45,
    metalness: 0.96,
    roughness: 0.24,
    clearcoat: 1,
    clearcoatRoughness: 0.14,
  });

  ringMat.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = dissolveUni;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAperturePos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAperturePos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uDissolve;\nvarying vec3 vAperturePos;\n${PROCEDURAL_TURB_GLSL}`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float npCut = npNoise(vAperturePos * 2.4) * 0.5 + 0.5;
         float npEdge = (1.0 - smoothstep(-0.08, 0.14, npCut - uDissolve)) * smoothstep(0.01, 0.08, uDissolve);
         gl_FragColor.rgb += vec3(0.0, 0.88, 1.0) * npEdge * 2.2;
         if (uDissolve > 0.005 && npCut < uDissolve) discard;
         #include <dithering_fragment>`,
      );
  };

  const ring = new THREE.Mesh(ringGeo, ringMat);
  group.add(ring);

  const discMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uVis: { value: 1 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uVis;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        if (r > 1.0) discard;
        float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.1);
        float glow = smoothstep(0.0, 0.9, r);
        vec3 col = mix(vec3(0.08, 0.36, 0.86), vec3(0.0, 0.9, 1.0), rim);
        float a = (0.14 + 0.3 * rim + 0.1 * glow) * uVis;
        gl_FragColor = vec4(col, a);
      }
    `,
  });

  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.08, 96), discMat);
  group.add(disc);

  return { group, ring, ringGeo, ringMat, disc, discMat, dissolveUni };
}

function createMorphSwarm(scene: THREE.Scene, ringGeo: THREE.TorusGeometry, count: number) {
  const geo = new THREE.BufferGeometry();
  const sampler = new MeshSurfaceSampler(new THREE.Mesh(ringGeo)).build();
  const tmp = new THREE.Vector3();
  const { pos, aRing, aGalaxy, aVortex, aSeed } = buildMorphSwarmBuffers(count, () => {
    sampler.sample(tmp);
    return [tmp.x, tmp.y, tmp.z];
  });

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRing', new THREE.BufferAttribute(aRing, 3));
  geo.setAttribute('aGalaxy', new THREE.BufferAttribute(aGalaxy, 3));
  geo.setAttribute('aVortex', new THREE.BufferAttribute(aVortex, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpin: { value: 1 },
      uMelt: { value: 0 },
      uScatter: { value: 0 },
      uSpread: { value: 0 },
      uVortex: { value: 0 },
      uVis: { value: 1 },
    },
    vertexShader: `
      attribute vec3 aRing;
      attribute vec3 aGalaxy;
      attribute vec3 aVortex;
      attribute float aSeed;
      uniform float uTime;
      uniform float uSpin;
      uniform float uMelt;
      uniform float uScatter;
      uniform float uSpread;
      uniform float uVortex;
      uniform float uVis;
      varying float vSeed;
      varying float vHeat;
      void main() {
        vSeed = aSeed;
        vec3 base = mix(position, aRing, clamp(uMelt * 1.4, 0.0, 1.0));
        vec3 galaxy = aGalaxy * (1.0 + uSpread * 0.65);
        float theta = uTime * 0.16 * uSpin * (0.4 + aSeed * 0.6);
        float c = cos(theta);
        float s = sin(theta);
        galaxy.xz = mat2(c, -s, s, c) * galaxy.xz;

        vec3 p = mix(base, galaxy, uScatter);
        p = mix(p, aVortex, uVortex);

        p.x += sin(uTime * 0.9 + aSeed * 19.0) * 0.06;
        p.y += cos(uTime * 0.75 + aSeed * 23.0) * 0.06;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((16.0 + aSeed * 14.0) / max(1.0, -mv.z), 1.4, 6.2) * uVis;
        vHeat = clamp(0.35 + aSeed * 0.65 + uMelt * 0.35, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uVis;
      varying float vSeed;
      varying float vHeat;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float soft = exp(-r2 * 14.0);
        vec3 deepCobalt = vec3(0.11, 0.44, 0.95);
        vec3 neonCyan = vec3(0.22, 0.88, 1.0);
        vec3 proofEmerald = vec3(0.20, 0.96, 0.65);
        vec3 col = mix(deepCobalt, neonCyan, vHeat);
        if (vSeed > 0.84) col = mix(col, proofEmerald, 0.65);
        gl_FragColor = vec4(col, soft * uVis * 0.78);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  scene.add(points);
  return { points, geo, mat };
}

function createLaserBeams(scene: THREE.Scene) {
  const makeBeamMat = (rgb: [number, number, number]) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uVis: { value: 1 },
        uTime: { value: 0 },
        uColor: { value: new THREE.Vector3(...rgb) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uVis;
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float axial = sin(vUv.y * 3.14159);
          float pulse = 0.84 + 0.16 * sin(vUv.y * 14.0 - uTime * 3.4);
          gl_FragColor = vec4(uColor, axial * pulse * uVis * 0.72);
        }
      `,
    });

  const beamInGeo = new THREE.CylinderGeometry(0.052, 0.095, 8.4, 24, 1, true);
  const beamInMat = makeBeamMat([0.22, 0.74, 0.97]);
  const beamIn = new THREE.Mesh(beamInGeo, beamInMat);
  beamIn.position.set(-3.2, 0.56, 0);
  beamIn.rotation.z = Math.atan2(3.6, 0.62);

  const beamOutGeo = new THREE.CylinderGeometry(0.028, 0.048, 8.4, 24, 1, true);
  const beamOutMat = makeBeamMat([0.20, 0.96, 0.65]);
  const beamOut = new THREE.Mesh(beamOutGeo, beamOutMat);
  beamOut.position.set(3.2, -0.56, 0);
  beamOut.rotation.z = Math.atan2(3.6, 0.62);

  const beamGroup = new THREE.Group();
  beamGroup.add(beamIn, beamOut);
  scene.add(beamGroup);
  return { beamGroup, beamIn, beamInGeo, beamInMat, beamOut, beamOutGeo, beamOutMat };
}

export class StageGL {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  readonly bloomPass: UnrealBloomPass;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly aperture: ReturnType<typeof createOrbitAperture>;
  private readonly swarm: ReturnType<typeof createMorphSwarm>;
  private readonly beams: ReturnType<typeof createLaserBeams>;
  private readonly ro: ResizeObserver;
  private ptrX = 0;
  private ptrY = 0;
  private t = 0;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor('#04070f', 1);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#04070f', 0.042);

    this.camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);
    this.camera.position.set(0, 0, 6.2);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    const key = new THREE.DirectionalLight('#7dd3fc', 2.6);
    key.position.set(4, 5, 6);
    const fill = new THREE.DirectionalLight('#34f5a5', 1.4);
    fill.position.set(-5, -3, 4);
    this.scene.add(key, fill);

    const count = window.innerWidth <= 768 ? 5200 : 12000;
    this.aperture = createOrbitAperture(this.scene);
    this.beams = createLaserBeams(this.scene);
    this.swarm = createMorphSwarm(this.scene, this.aperture.ringGeo, count);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(canvas.clientWidth || 1, canvas.clientHeight || 1), 0.45, 0.55, 0.65);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.resize();
  }

  setPointer(nx: number, ny: number) {
    this.ptrX = nx;
    this.ptrY = ny;
  }

  resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  render(state: GLState, dt: number) {
    if (this.disposed) return;
    this.t += dt;

    this.camera.position.set(state.camX + this.ptrX * 0.25, state.camY - this.ptrY * 0.18, state.camZ);
    this.camera.lookAt(this.ptrX * 0.12, state.lookY, 0);

    const ringOffsetX = state.lensX;
    this.aperture.group.position.set(ringOffsetX, state.lensY, state.lensZ);
    this.beams.beamGroup.position.set(ringOffsetX, state.lensY, state.lensZ);
    this.aperture.group.visible = state.lensVis > 0.01;
    this.aperture.group.rotation.y = this.t * 0.24 + this.ptrX * 0.22;
    this.aperture.group.rotation.x = 0.22 + Math.sin(this.t * 0.35) * 0.08 - this.ptrY * 0.16;
    this.aperture.ringMat.opacity = state.lensVis;
    this.aperture.dissolveUni.value = state.dissolve;
    this.aperture.discMat.uniforms.uVis.value = state.lensVis * (1 - state.dissolve);

    this.swarm.points.position.set(ringOffsetX * (1 - state.scatter), state.lensY * (1 - state.scatter), 0);

    this.beams.beamIn.visible = state.beamIn > 0.01 && state.lensVis > 0.05;
    this.beams.beamOut.visible = state.beamOut > 0.01 && state.lensVis > 0.05;
    this.beams.beamInMat.uniforms.uVis.value = state.beamIn * state.lensVis;
    this.beams.beamOutMat.uniforms.uVis.value = state.beamOut * state.lensVis;
    this.beams.beamInMat.uniforms.uTime.value = this.t;
    this.beams.beamOutMat.uniforms.uTime.value = this.t;

    this.swarm.mat.uniforms.uTime.value = this.t;
    this.swarm.mat.uniforms.uSpin.value = state.spin;
    this.swarm.mat.uniforms.uMelt.value = state.lensMelt;
    this.swarm.mat.uniforms.uScatter.value = state.scatter;
    this.swarm.mat.uniforms.uSpread.value = state.galaxySpread;
    this.swarm.mat.uniforms.uVortex.value = state.vortex;
    this.swarm.mat.uniforms.uVis.value = state.particles;

    this.bloomPass.strength = state.bloom;
    this.composer.render();
  }

  dispose() {
    this.disposed = true;
    this.ro.disconnect();
    this.aperture.ringGeo.dispose();
    this.aperture.ringMat.dispose();
    this.aperture.disc.geometry.dispose();
    this.aperture.discMat.dispose();
    this.beams.beamInGeo.dispose();
    this.beams.beamInMat.dispose();
    this.beams.beamOutGeo.dispose();
    this.beams.beamOutMat.dispose();
    this.swarm.geo.dispose();
    this.swarm.mat.dispose();
    this.envRT.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
