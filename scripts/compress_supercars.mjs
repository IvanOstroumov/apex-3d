import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const MODELS_DIR = '/home/antigravity/f1-apex-3d-fh6/public/assets/models';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  });

const allIds = [
  'audi_r8', 'porsche_911_gt3', 'ferrari_488', 'lambo_huracan',
  'nissan_gtr', 'bmw_m4', 'mclaren_720s', 'amg_gt',
  'corvette_c8', 'mustang_gt500', 'bugatti_chiron', 'koenigsegg_jesko',
  'mazda_rx7', 'subaru_wrx', 'ferrari_f40', 'skyline_r34', 'ford_raptor'
];
const only = process.env.ONLY_CARS ? new Set(process.env.ONLY_CARS.split(',')) : null;
const ids = only ? allIds.filter((id) => only.has(id)) : allIds;

for (const id of ids) {
  const rawPath = path.join(MODELS_DIR, `${id}_raw.glb`);
  if (!fs.existsSync(rawPath)) continue;
  const outLod0 = path.join(MODELS_DIR, `${id}.glb`);
  const outLod1 = path.join(MODELS_DIR, `${id}_lod1.glb`);

  // LOD0 (Hero / Player / Showroom)
  const doc0 = await io.read(rawPath);
  await doc0.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    weld(),
    prune({ keepLeaves: true, propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  await io.write(outLod0, doc0);

  // LOD1 (Distant AI cars ~35% triangles for 60-120 FPS in 20-car races)
  const doc1 = await io.read(rawPath);
  await doc1.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    weld(),
    simplify({ simplifier: MeshoptSimplifier, ratio: 0.35, error: 0.012 }),
    prune({ keepLeaves: true, propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  await io.write(outLod1, doc1);

  fs.unlinkSync(rawPath);

  const kb0 = (fs.statSync(outLod0).size / 1024).toFixed(1);
  const kb1 = (fs.statSync(outLod1).size / 1024).toFixed(1);
  console.log(`[MESHOPT] ${id}: LOD0=${kb0} KB, LOD1=${kb1} KB`);
}
