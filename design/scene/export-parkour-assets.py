"""Rebuild the rooftop GLBs from the original Quaternius archives."""

import copy
import json
import struct
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'assets'
OUTPUT = ROOT / 'public' / 'rooftop'


def read_glb(data):
    json_size, = struct.unpack_from('<I', data, 12)
    end = 20 + json_size
    return json.loads(data[20:end]), data[end + 8:]


def write_glb(path, document, buffer):
    document['buffers'] = [{'byteLength': len(buffer)}]
    metadata = json.dumps(document, separators=(',', ':')).encode()
    metadata += b' ' * (-len(metadata) % 4)
    buffer += b'\0' * (-len(buffer) % 4)
    header = struct.pack('<4sII', b'glTF', 2, 28 + len(metadata) + len(buffer))
    path.write_bytes(header + struct.pack('<I4s', len(metadata), b'JSON') + metadata
                     + struct.pack('<I4s', len(buffer), b'BIN\0') + buffer)


def transfer_accessors(source, binary, target):
    """Copy only the views referenced by exported meshes, skins and clips."""
    accessors = {}
    views = {}

    def transfer(index):
        if index in accessors:
            return accessors[index]
        accessor = source['accessors'][index].copy()
        old_view = accessor['bufferView']
        if old_view not in views:
            view = source['bufferViews'][old_view].copy()
            start = view.get('byteOffset', 0)
            data = target.binary
            data.extend(b'\0' * (-len(data) % 4))
            view['byteOffset'] = len(data)
            data.extend(binary[start:start + view['byteLength']])
            views[old_view] = len(target.document['bufferViews'])
            target.document['bufferViews'].append(view)
        accessor['bufferView'] = views[old_view]
        accessors[index] = len(target.document['accessors'])
        target.document['accessors'].append(accessor)
        return accessors[index]

    return transfer


class Export:
    def __init__(self):
        self.document = {key: [] for key in ('nodes', 'meshes', 'materials', 'accessors', 'bufferViews')}
        self.document.update(asset={'version': '2.0', 'copyright': 'Quaternius (CC0 1.0)'}, scene=0)
        self.binary = bytearray()

    def save(self, name, roots):
        self.document['scenes'] = [{'nodes': roots}]
        write_glb(OUTPUT / name, self.document, self.binary)


def material(name, color, roughness, metalness=0):
    def linear(value):
        channel = int(value, 16) / 255
        return ((channel + 0.055) / 1.055) ** 2.4 if channel > 0.04045 else channel / 12.92

    return {'name': name, 'pbrMetallicRoughness': {
        'baseColorFactor': [linear(color[i:i + 2]) for i in (0, 2, 4)] + [1],
        'roughnessFactor': roughness, 'metallicFactor': metalness,
    }}


def add_clips(animations, node_indices, source, copy_accessor, names):
    for clip in source['animations']:
        if clip['name'] not in names:
            continue
        animation = {'name': names[clip['name']], 'channels': [], 'samplers': []}
        for channel in clip['channels']:
            node = source['nodes'][channel['target']['node']]
            path = channel['target']['path']
            # Rapier handles displacement, including the climb's lift and pull.
            if path == 'scale' or (path == 'translation' and node['name'] != 'pelvis'):
                continue
            sampler = clip['samplers'][channel['sampler']].copy()
            sampler['input'] = copy_accessor(sampler['input'])
            sampler['output'] = copy_accessor(sampler['output'])
            animation['channels'].append({'target': {'path': path, 'node': node_indices[node['name']]},
                                          'sampler': len(animation['samplers'])})
            animation['samplers'].append(sampler)
        animations.append(animation)


def runner_mesh_roots(document, mannequin):
    """Give each skinned material its own render node while sharing all buffers and joints."""
    node = document['nodes'][mannequin]
    mesh = document['meshes'][node['mesh']]
    first, *additional = mesh['primitives']
    mesh['primitives'] = [first]
    roots = [mannequin]
    # PlayCanvas 2.24 acquires a skin reference twice for sibling primitives on
    # one render component. Separate nodes give each acquisition one owner.
    for primitive in additional:
        name = document['materials'][primitive['material']]['name']
        roots.append(len(document['nodes']))
        document['nodes'].append({**node, 'name': name, 'mesh': len(document['meshes'])})
        document['meshes'].append({'name': name, 'primitives': [primitive]})
    return roots


def export_runner():
    with ZipFile(ASSETS / 'Universal Animation Library[Standard].zip') as archive:
        entry = next(name for name in archive.namelist() if name.endswith('/UAL1_Standard.glb'))
        document, binary = read_glb(archive.read(entry))

    target = Export()
    out = target.document
    transfer = transfer_accessors(document, binary, target)
    out['nodes'] = document['nodes']
    out['materials'] = [material('Concrete shell', 'e0e0d8', 0.52, 0.12),
                        material('Graphite joints', '303a3a', 0.62)]
    out['meshes'] = document['meshes']
    for mesh in out['meshes']:
        for primitive in mesh['primitives']:
            primitive['attributes'] = {name: transfer(index) for name, index in primitive['attributes'].items()
                                       if not name.startswith('TEXCOORD_')}
            primitive['indices'] = transfer(primitive['indices'])
    out['skins'] = document['skins']
    for skin in out['skins']:
        skin['inverseBindMatrices'] = transfer(skin['inverseBindMatrices'])

    out['animations'] = []
    node_indices = {node['name']: i for i, node in enumerate(out['nodes'])}

    add_clips(out['animations'], node_indices, document, transfer, {'Idle_Loop': 'Idle', 'Sprint_Loop': 'Run', 'Jump_Start': 'Takeoff',
                                   'Jump_Loop': 'Airborne', 'Jump_Land': 'Land'})
    with ZipFile(ASSETS / 'Universal Animation Library 2[Standard].zip') as archive:
        entry = next(name for name in archive.namelist() if name.endswith('/UAL2_Standard.glb'))
        second, second_binary = read_glb(archive.read(entry))
    add_clips(out['animations'], node_indices, second, transfer_accessors(second, second_binary, target), {'ClimbUp_1m': 'Mantle'})
    roots = list(document['scenes'][document['scene']]['nodes'])
    # The source armature is an identity container. Make its skinned mesh a
    # scene root so glTF clients agree about which transforms affect the skin.
    armature = out['nodes'][node_indices['Armature']]
    mannequin = node_indices['Mannequin']
    armature['children'].remove(mannequin)
    roots.extend(runner_mesh_roots(out, mannequin))
    target.save('runner.glb', roots)


def export_rooftop():
    target = Export()
    out = target.document
    out['materials'] = [material('Cast concrete', 'a8aaa5', 0.82),
                        material('Brushed graphite', '4c5454', 0.62, 0.35),
                        material('Service housing', '8f9690', 0.54, 0.2),
                        material('Curtain wall frame', '353d3c', 0.46, 0.62),
                        material('Smoked glazing', '4b5756', 0.22, 0.62),
                        material('Window backing', '343b3a', 0.7),
                        material('Service door', '626b66', 0.62, 0.22)]
    parts = {'Stairs_Entrance_Concrete': [0, 1], 'Cornice_Metal_Center': [1], 'Prop_ACUnit': [2],
             'Metal_FullWindow': [3, 4, 5], 'Door_2': [6, 5], 'Stairs_Rails_Metal': [3]}
    with ZipFile(ASSETS / 'Downtown City MegaKit[Standard].zip') as archive:
        for name, materials in parts.items():
            entry = f'Exports/glTF (Godot)/{name}.gltf'
            source = json.loads(archive.read(entry))
            binary = archive.read(str(Path(entry).with_name(source['buffers'][0]['uri'])))
            transfer = transfer_accessors(source, binary, target)
            mesh = copy.deepcopy(source['meshes'][0])
            positions = [source['accessors'][p['attributes']['POSITION']] for p in mesh['primitives']]
            low = [min(a['min'][i] for a in positions) for i in range(3)]
            high = [max(a['max'][i] for a in positions) for i in range(3)]
            scale = [1 / (b - a) for a, b in zip(low, high)]
            origin = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2]
            for primitive, material_index in zip(mesh['primitives'], materials, strict=True):
                primitive['attributes'] = {key: transfer(primitive['attributes'][key]) for key in ('POSITION', 'NORMAL')}
                primitive['indices'] = transfer(primitive['indices'])
                primitive['material'] = material_index
            out['nodes'].append({'name': name, 'mesh': len(out['meshes']), 'scale': scale,
                                 'translation': [-a * b for a, b in zip(origin, scale)]})
            out['meshes'].append(mesh)
    target.save('rooftop-kit.glb', list(range(len(out['nodes']))))


if __name__ == '__main__':
    export_runner()
    export_rooftop()
