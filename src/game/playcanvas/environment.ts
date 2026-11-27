import {
  AppBase, BLEND_NORMAL, BoundingBox, CULLFACE_NONE, Entity, FOG_LINEAR,
  Mat4, SEMANTIC_POSITION, ShaderMaterial, StandardMaterial, type RenderComponent,
} from 'playcanvas';
import { loadGameAsset } from './assets';
import { gameStore } from '../gameStore';
import { finishSurfaces } from './environmentSurfaces';

const skyShader = {
  uniqueName: 'OrbitalStationPanorama',
  attributes: { position: SEMANTIC_POSITION },
  vertexGLSL: `
    attribute vec3 position;
    uniform mat4 matrix_view;
    uniform mat4 matrix_projection;
    varying vec3 ray;
    void main() {
      ray = position;
      vec4 clip = matrix_projection * vec4(mat3(matrix_view) * position, 1.);
      gl_Position = clip.xyww;
    }`,
  fragmentGLSL: `
    varying vec3 ray;
    uniform sampler2D panorama;
    uniform float daylight;
    void main() {
      vec3 dir = normalize(ray);
      vec2 uv = vec2(atan(dir.x, dir.z) * .15915494 + .5, .5 - asin(clamp(dir.y,-1.,1.)) * .31830989);
      vec3 color = texture2D(panorama, uv).rgb;
      gl_FragColor = vec4(mix(color, color + (1.-color)*.17, daylight),1.);
    }`,
};

const ringShader = {
  uniqueName: 'OrbitalCheckpointRegistration',
  attributes: { position: SEMANTIC_POSITION },
  vertexGLSL: `
    attribute vec3 position;
    uniform mat4 matrix_model;
    uniform mat4 matrix_viewProjection;
    varying vec2 pad;
    void main() {
      pad = position.xz * 2.;
      gl_Position = matrix_viewProjection * matrix_model * vec4(position, 1.);
    }`,
  fragmentGLSL: `
    varying vec2 pad;
    uniform float unlocked;
    uniform float sweep;
    void main() {
      float radius = length(pad);
      float aa = max(fwidth(radius), .002);
      float angle = atan(pad.y, pad.x);
      float rim = 1. - smoothstep(.025, .025 + aa, abs(radius - .86));
      float breaks = smoothstep(.2, .3, abs(sin(angle * 2. + .785)));
      float ticks = smoothstep(.8, .98, cos(angle * 24.));
      float track = max(rim * breaks, ticks * (1. - smoothstep(.025, .025 + aa, abs(radius - .72))));
      float coverage = max(track, (1. - smoothstep(.051, .051 + aa, abs(radius - .86))) * breaks);
      if (coverage < .015) discard;
      float pulse = smoothstep(.77, 1., cos(angle - sweep)) * unlocked;
      vec3 ink = mix(vec3(.18,.25,.16), vec3(.34,.48,.24), unlocked);
      gl_FragColor = vec4(mix(vec3(.15,.19,.16), ink * (.9 + .2*pulse), track), coverage*.96);
    }`,
};

// Each tile/rail batch has one GPU matrix buffer. Cull its full footprint rather
// than the single source triangle mesh at the origin.
function boundInstances(render: RenderComponent) {
  const matrix = new Mat4();
  const bounds = new BoundingBox();
  for (const instance of render.meshInstances) {
    const vertices = instance.instancingData?.vertexBuffer;
    if (!vertices || !instance.mesh) continue;
    const values = new Float32Array(vertices.storage);
    const aggregate = new BoundingBox();
    for (let i = 0; i < vertices.numVertices; i++) {
      matrix.data.set(values.subarray(i * 16, i * 16 + 16));
      bounds.setFromTransformedAabb(instance.mesh.aabb, matrix);
      if (i) aggregate.add(bounds);
      else aggregate.copy(bounds);
    }
    instance.setCustomAabb(aggregate);
    instance.cull = true;
  }
}

export async function createEnvironment(app: AppBase, mobile: boolean, signal?: AbortSignal) {
  const files = await Promise.allSettled([
    loadGameAsset(app, '/station/playcanvas-station.glb', 'container', signal),
    loadGameAsset(app, '/station/playcanvas-sky.webp', 'texture', signal, { flipY: false, mipmaps: false, minfilter: 'linear', addressv: 'clamp' }),
    loadGameAsset(app, '/station/playcanvas-probe.png', 'texture', signal, { type: 'rgbp', flipY: false, mipmaps: false, minfilter: 'linear', addressu: 'clamp', addressv: 'clamp' }),
    loadGameAsset(app, '/station/playcanvas-visibility.png', 'texture', signal, { flipY: false, mipmaps: false, minfilter: 'linear', addressu: 'clamp', addressv: 'clamp' }),
  ] as const);
  const [model, panorama, probe, visibility] = files;
  const root = new Entity('Orbital station', app);
  const ownedMaterials: ShaderMaterial[] = [];
  let unsubscribe: (() => void) | undefined;
  function destroy() {
    unsubscribe?.();
    app.scene.envAtlas = null;
    root.destroy();
    for (const material of ownedMaterials) material.destroy();
    for (const result of files) {
      if (result.status === 'fulfilled') {
        app.assets.remove(result.value);
        result.value.unload();
      }
    }
  }

  try {
    if (model.status === 'rejected') throw model.reason;
    if (panorama.status === 'rejected') throw panorama.reason;
    if (probe.status === 'rejected') throw probe.reason;
    if (visibility.status === 'rejected') throw visibility.reason;
    finishSurfaces(app, model.value.resource!, visibility.value.resource!);
    const station = model.value.resource!.instantiateRenderEntity({ castShadows: true, receiveShadows: true });
    root.addChild(station);
    for (const component of station.findComponents('render')) boundInstances(component as RenderComponent);
    for (const asset of model.value.resource!.textures) {
      if (asset.resource) asset.resource.anisotropy = mobile ? 2 : 4;
    }
    const floor = model.value.resource!.materials.find(asset => asset.resource?.name === 'ServiceFloor')?.resource;
    // The reflection atlas contains softboxes; its sharpest level is not the visible sky.
    app.scene.sky.enabled = false;
    app.scene.envAtlas = probe.value.resource!;

    const sky = new Entity('Cloud sea and alpine horizon', app);
    const skyMaterial = new ShaderMaterial(skyShader);
    ownedMaterials.push(skyMaterial);
    skyMaterial.cull = CULLFACE_NONE;
    skyMaterial.depthWrite = false;
    skyMaterial.setParameter('panorama', panorama.value.resource!);
    sky.addComponent('render', { type: 'box', castShadows: false, receiveShadows: false, material: skyMaterial });
    sky.render!.meshInstances[0].cull = false;
    root.addChild(sky);

    let checkpoints = gameStore.getState().checkpoints;
    const rings = checkpoints.map(checkpoint => {
      const ring = new Entity('Registration ' + checkpoint.id, app);
      const ink = new ShaderMaterial(ringShader);
      ownedMaterials.push(ink);
      ink.blendType = BLEND_NORMAL;
      ink.depthWrite = false;
      ink.setParameter('unlocked', Number(checkpoint.unlocked));
      ink.setParameter('sweep', 0);
      ring.addComponent('render', { type: 'plane', material: ink, castShadows: false, receiveShadows: false });
      const [x, y, z] = checkpoint.position;
      ring.setPosition(x, y + .014, checkpoint.id === 'cp-explorations' ? z - .53 : z);
      ring.setLocalScale(1.12, 1, 1.12);
      root.addChild(ring);
      return ink;
    });
    unsubscribe = gameStore.subscribe(() => {
      const next = gameStore.getState().checkpoints;
      if (checkpoints === next) return;
      checkpoints = next;
      rings.forEach((ink, i) => ink.setParameter('unlocked', Number(checkpoints[i].unlocked)));
    });
    const rotor = station.findByName('HabitatRotor')!;
    const dish = station.findByName('TrackingDish')!;
    const cargo = station.findByName('CargoCarrier')!;
    const cars = [station.findByName('Transit0')!, station.findByName('Transit1')!];
    const cargoX = cargo.getLocalPosition().x;
    const cargoY = cargo.getLocalPosition().y;
    const cargoZ = cargo.getLocalPosition().z;
    let time = 0;
    app.root.addChild(root);
    function theme(light: boolean) {
      app.scene.fog.type = FOG_LINEAR;
      app.scene.fog.color.fromString(light ? '#b8d3b3' : '#a5c7a2');
      app.scene.fog.start = 18;
      app.scene.fog.end = 84;
      app.scene.skyboxIntensity = light ? .9 : .72;
      skyMaterial.setParameter('daylight', Number(light));
      if (floor instanceof StandardMaterial) {
        floor.diffuse.fromString(light ? '#c6cdc0' : '#a7b0a4');
        floor.update();
      }
    }
    function update(dt: number, deterministic: boolean) {
      if (deterministic || !dt) return;
      time += dt;
      rotor.rotateLocal(0, 0, dt * .688);
      dish.rotateLocal(0, dt * 2.005, 0);
      cargo.setLocalPosition(cargoX + .83 * Math.max(-1, Math.min(1, 1.3 * Math.sin(time * .41))), cargoY, cargoZ);
      for (let i = 0; i < cars.length; i++) {
        const t = time * .075 * (i ? -.73 : 1) + i * 2.25;
        cars[i].setLocalPosition(-23 + Math.sin(t) * 17, 5.6 + i * 2.2 + Math.sin(t * 2) * .35, -33 + Math.cos(t) * 5.2);
        cars[i].setLocalEulerAngles(0, Math.atan2(17 * Math.cos(t), -5.2 * Math.sin(t)) * 180 / Math.PI, 0);
      }
      for (let i = 0; i < rings.length; i++) {
        if (checkpoints[i].unlocked) rings[i].setParameter('sweep', time * .62);
      }
    }
    theme(false);
    return { theme, update, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
