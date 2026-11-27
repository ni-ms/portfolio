// Browser-side conversion of the current procedural station to glTF.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURSE_BOUNDS } from '../../src/game/courseConfig';

function floorMap() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const { startRooftop, workRooftop, explorationRooftop, resumeRooftop, serviceFoundations } = COURSE_BOUNDS;
  const shadows = [
    startRooftop.mainSlab,
    startRooftop.lowerLanding,
    workRooftop.mainSlab,
    explorationRooftop.upperTerrace,
    explorationRooftop.lowerTerrace,
    resumeRooftop.mainSlab,
    resumeRooftop.lowerLanding,
    ...serviceFoundations,
  ];
  const {
    position: [cx, , cz],
    size: [width, , depth],
  } = COURSE_BOUNDS.groundSlab;
  ctx.scale(canvas.width / width, canvas.height / depth);
  ctx.translate(width / 2 - cx, depth / 2 - cz);
  ctx.fillStyle = '#efefef';
  ctx.fillRect(-14, -12, 30, 26);
  for (let row = -7; row <= 6; row++)
    for (let col = -6; col <= 6; col++) {
      const x = col * 3.3 - (Math.abs(row) % 2) * 1.65,
        z = row * 2.1;
      const gray = Math.round(229 + 17 * (0.5 + 0.5 * Math.sin(col * 19 + row * 139)));
      ctx.fillStyle = 'rgb(' + gray + ',' + gray + ',' + gray + ')';
      ctx.fillRect(x, z, 3.3, 2.1);
      ctx.strokeStyle = '#999999';
      ctx.lineWidth = 0.018;
      ctx.strokeRect(x + 0.014, z + 0.014, 3.27, 2.07);
    }
  ctx.fillStyle = '#838983';
  for (let x = -10.5; x <= 13; x += 7)
    for (let z = -12; z <= 13; z += 0.24) ctx.fillRect(x - 0.095, z, 0.19, 0.076);
  ctx.strokeStyle = '#acb594';
  ctx.lineWidth = 0.044;
  for (const x of [-10.02, -9.38, 11.38, 12.02]) {
    ctx.beginPath();
    ctx.moveTo(x, -12);
    ctx.lineTo(x, 13);
    ctx.stroke();
  }
  // Precompute the contact gradient on the ground. This avoids per-pixel slab loops at runtime.
  for (const {
    position: [x, , z],
    size: [w, , d],
  } of shadows) {
    for (let i = 20; i >= 1; i--) {
      const spread = i / 20;
      ctx.fillStyle = 'rgba(31,40,33,.032)';
      ctx.beginPath();
      ctx.roundRect(x - w / 2 - spread, z - d / 2 - spread, w + 2 * spread, d + 2 * spread, spread);
      ctx.fill();
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function materialKey(mat) {
  return [
    mat.type,
    mat.color?.getHex(),
    mat.emissive?.getHex(),
    mat.emissiveIntensity,
    mat.roughness,
    mat.metalness,
    mat.opacity,
    mat.side,
    mat.map?.uuid,
    mat.vertexColors,
  ].join('/');
}

function visibilityAtlas(material) {
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  material.onBeforeCompile(shader);
  const volume = shader.uniforms.stationSky.value.image;
  const columns = 13,
    { width, height, depth } = volume;
  const canvas = document.createElement('canvas');
  canvas.width = columns * width;
  canvas.height = Math.ceil(depth / columns) * height;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  for (let z = 0; z < depth; z++)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const value = volume.data[x + (y + z * height) * width];
        const index = ((z % columns) * width + x + (Math.floor(z / columns) * height + y) * canvas.width) * 4;
        pixels.data.set([value, value, value, 255], index);
      }
  ctx.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png').split(',')[1];
}

export async function bake(live) {
  live.updateMatrixWorld(true);
  const output = new T.Scene(),
    root = new T.Group();
  output.add(root);
  root.name = 'Environment';
  const moving = new Map();
  function animated(node, name) {
    if (!node) throw new Error('Missing ' + name);
    const target = new T.Group();
    target.name = name;
    node.matrixWorld.decompose(target.position, target.quaternion, target.scale);
    root.add(target);
    moving.set(node, target);
    return target;
  }
  animated(live.getObjectByName('Rotating habitat').children[0], 'HabitatRotor');
  const transit = live.getObjectByName('Outboard transit');
  transit.children.forEach((car, i) => animated(car, 'Transit' + i));
  // Identify articulated source groups by geometry rather than their current world position.
  const dish = live.getObjectByName('Outer station').children.find((child) => {
    let hasDish = false;
    child.traverse((node) => {
      if (node.geometry?.type === 'LatheGeometry') hasDish = true;
    });
    return hasDish;
  });
  animated(dish, 'TrackingDish');
  const booth = live.getObjectByName('Dispatch source').children[0];
  const operator = booth.children.find((child) => child.getObjectByProperty('type', 'SkinnedMesh'));
  animated(
    booth.children.find((child) => child.isGroup && child !== operator),
    'CargoCarrier',
  );
  const skips = new Set([live.getObjectByName('Cloud sea and alpine horizon'), operator]);
  const sections = new Map(),
    materialCache = new Map();
  root.updateMatrixWorld(true);
  const decks = live.getObjectByName('Station decks');
  const floor = decks.children[0];
  const visibility = visibilityAtlas(live.getObjectByName('Station ceramic').material);
  for (const deck of decks.children) {
    if (deck.isInstancedMesh && !deck.material.name) deck.material.name = deck.name;
  }
  const hatches = live.getObjectByName('Arrival maintenance hatches');
  hatches.traverse((node) => {
    if (node.isMesh && node.material.color?.getHex() === 0xe2e6dd) node.material.name = 'MaintenanceHatch';
  });
  floor.material.map = floorMap();
  floor.material.name = 'ServiceFloor';
  let serial = 0;
  function groupMesh(obj, owner) {
    const mat = obj.material;
    if (Array.isArray(mat)) throw new Error('Unassigned material array ' + obj.name);
    if (mat.isShaderMaterial) throw new Error('Unbaked shader ' + obj.name);
    // glTF color attributes are normalized; retain the nursery midrib contrast.
    const colors = obj.geometry.getAttribute('color');
    if (colors && !obj.geometry.userData.normalizedColors) {
      let peak = 1;
      for (const channel of colors.array) peak = Math.max(peak, channel);
      if (peak > 1) for (let i = 0; i < colors.array.length; i++) colors.array[i] /= peak;
      obj.geometry.userData.normalizedColors = true;
    }
    if (mat.emissive?.getHex() === 0) mat.emissiveIntensity = 1;
    const key = materialKey(mat);
    const shared = materialCache.get(key) ?? mat;
    materialCache.set(key, shared);
    const local = new T.Matrix4().copy(owner.matrixWorld).invert().multiply(obj.matrixWorld);
    if (obj.isInstancedMesh) {
      const colors = new Map();
      for (let i = 0; i < obj.count; i++) {
        const color = obj.instanceColor
          ? new T.Color().fromBufferAttribute(obj.instanceColor, i).getHex()
          : null;
        const indices = colors.get(color) ?? [];
        indices.push(i);
        colors.set(color, indices);
      }
      for (const [color, indices] of colors) {
        const material = color === null ? shared : shared.clone();
        if (color !== null) material.color.multiply(new T.Color(color));
        const batch = new T.InstancedMesh(obj.geometry, material, indices.length);
        const matrix = new T.Matrix4();
        indices.forEach((index, i) => {
          obj.getMatrixAt(index, matrix);
          batch.setMatrixAt(i, matrix);
        });
        batch.name = obj.name || 'Instances' + serial++;
        local.decompose(batch.position, batch.quaternion, batch.scale);
        owner.add(batch);
      }
    } else {
      const sectionKey =
        owner.id +
        '|' +
        key +
        '|' +
        Number(obj.castShadow) +
        '|' +
        Object.keys(obj.geometry.attributes).sort().join();
      const section = sections.get(sectionKey) ?? {
        geometry: [],
        owner,
        material: shared,
        name: mat.name || obj.name,
      };
      const geometry = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      geometry.applyMatrix4(local);
      section.geometry.push(geometry);
      sections.set(sectionKey, section);
    }
  }
  function walk(obj, owner) {
    if (!obj.visible || skips.has(obj)) return;
    const parent = moving.get(obj) ?? owner;
    if (obj.isMesh) groupMesh(obj, parent);
    for (const child of obj.children) walk(child, parent);
  }
  walk(live, root);
  for (const section of sections.values()) {
    const mesh = new T.Mesh(mergeVertices(mergeGeometries(section.geometry)), section.material);
    mesh.name = section.name || 'Assembly' + serial++;
    section.owner.add(mesh);
  }
  const exporter = new GLTFExporter();
  const data = await exporter.parseAsync(output, { binary: true, maxTextureSize: 1536 });
  const blob = new Blob([data]);
  const glb = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.readAsDataURL(blob);
  });
  return { glb, visibility };
}
