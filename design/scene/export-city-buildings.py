"""Pack exterior architecture and shared PBR atlases from the Downtown City MegaKit."""

import json
import os
from pathlib import Path
from runpy import run_path
from shutil import which
from subprocess import PIPE, run  # nosec B404 - only run the fixed local asset tools below.
from tempfile import TemporaryDirectory
from zipfile import ZipFile


helpers = run_path(str(Path(__file__).with_name('export-parkour-assets.py')))
ASSETS, OUTPUT = helpers['ASSETS'], helpers['OUTPUT']
ENTRY = 'Exports/glTF (Godot)'
BUILDINGS = ('Building_Small_1', 'Building_Medium_2_001', 'Building_Large_2')
COMPRESSOR = Path(__file__).resolve().with_name('compress-city-kit.mjs')


def run_asset_tool(name, arguments, input_bytes=None):
    # Exclude the checkout, current directory and user-controlled PATH entries.
    if name not in ('ffmpeg', 'node'):
        raise ValueError(f'Unknown asset tool: {name}')
    search_path = os.pathsep.join(('/opt/homebrew/bin', '/usr/local/bin', os.defpath))
    executable = which(name, path=search_path)
    if executable is None:
        raise FileNotFoundError(f'Install {name} in one of {search_path}')
    # All options are authored below; archive data is supplied only on stdin.
    return run([executable, *arguments], input=input_bytes, stdout=PIPE, check=True,  # nosec B603
               shell=False).stdout


def add_atlas(target, archive, filename, base_color):
    # Keep the kit UV layouts. Preserve bump and roughness detail in the shared atlas.
    filters = 'scale=512:512:flags=lanczos'
    if base_color:
        filters += ',eq=saturation=0.34'
    jpg = run_asset_tool('ffmpeg', ['-v', 'error', '-f', 'image2pipe', '-i', 'pipe:0', '-vf', filters,
                                    '-frames:v', '1', '-f', 'mjpeg', '-pix_fmt', 'yuvj444p', '-q:v', '4', 'pipe:1'],
                         archive.read(f'{ENTRY}/{filename}'))
    out = target.document
    target.binary.extend(b'\0' * (-len(target.binary) % 4))
    view = len(out['bufferViews'])
    out['bufferViews'].append({'buffer': 0, 'byteOffset': len(target.binary), 'byteLength': len(jpg)})
    target.binary.extend(jpg)
    index = len(out['images'])
    out['images'].append({'name': filename, 'bufferView': view, 'mimeType': 'image/jpeg'})
    out['textures'].append({'source': index})
    return index


def export():
    target = helpers['Export']()
    out = target.document
    out.update(images=[], textures=[])
    atlases, materials = {}, {}
    with ZipFile(ASSETS / 'Downtown City MegaKit[Standard].zip') as archive:
        def texture(src, old, base_color=False):
            filename = src['images'][src['textures'][old['index']]['source']]['uri']
            if filename not in atlases:
                atlases[filename] = add_atlas(target, archive, filename, base_color)
            return {'index': atlases[filename]}

        def material(src, original):
            name = original['name']
            if name not in materials:
                material = {'name': name, 'pbrMetallicRoughness': {}}
                pbr = material['pbrMetallicRoughness']
                if name == 'MI_Glass':
                    pbr.update(baseColorFactor=[0.11, 0.14, 0.20, 1], roughnessFactor=0.22, metallicFactor=0.45)
                else:
                    old = original['pbrMetallicRoughness']
                    pbr.update(baseColorTexture=texture(src, old['baseColorTexture'], True),
                               metallicRoughnessTexture=texture(src, old['metallicRoughnessTexture']),
                               roughnessFactor=0.86, metallicFactor=0.74)
                    material['occlusionTexture'] = pbr['metallicRoughnessTexture']
                    material['normalTexture'] = {**texture(src, original['normalTexture']), 'scale': 0.75}
                materials[name] = len(out['materials'])
                out['materials'].append(material)
            return materials[name]

        for building in BUILDINGS:
            root = f'{ENTRY}/{building}'
            src = json.loads(archive.read(f'{root}.gltf'))
            transfer = helpers['transfer_accessors'](src, archive.read(f'{root}.bin'), target)
            primitives = []
            bounds = []
            for primitive in src['meshes'][0]['primitives']:
                original = src['materials'][primitive['material']]
                if original['name'].startswith(('MI_Interior', 'MI_FakeInterior')):
                    continue
                bounds.append(src['accessors'][primitive['attributes']['POSITION']])
                attrs = {key: transfer(primitive['attributes'][key]) for key in ('POSITION', 'NORMAL', 'TEXCOORD_0')}
                primitives.append({'attributes': attrs, 'indices': transfer(primitive['indices']),
                                   'material': material(src, original)})
            low = [min(a['min'][i] for a in bounds) for i in range(3)]
            high = [max(a['max'][i] for a in bounds) for i in range(3)]
            scale = [1 / (b - a) for a, b in zip(low, high)]
            origin = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2]
            out['nodes'].append({'name': building, 'mesh': len(out['meshes']), 'scale': scale,
                                 'translation': [-a * b for a, b in zip(origin, scale)]})
            out['meshes'].append({'primitives': primitives})

    out['scenes'] = [{'nodes': list(range(len(out['nodes'])))}]
    with TemporaryDirectory() as temp:
        raw = Path(temp) / 'city-raw.glb'
        helpers['write_glb'](raw, out, target.binary)
        run_asset_tool('node', [str(COMPRESSOR), str(raw), str(OUTPUT / 'city-kit.glb')])


if __name__ == '__main__':
    export()
