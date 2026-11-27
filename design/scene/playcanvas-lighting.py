"""Bake the orbital cloud sea and filtered station reflection probe. Requires NumPy and Pillow."""

from pathlib import Path
import numpy as np
from PIL import Image

OUTPUT = Path(__file__).resolve().parents[2] / "public" / "station"
PI = np.pi


def saturate(x):
    return np.clip(x, 0, 1)


def smooth(a, b, x):
    t = saturate((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def hash2(x, y):
    a, b = (x * 0.1031) % 1, (y * 0.1031) % 1
    dot = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33)
    return ((a + b + 2 * dot) * (a + dot)) % 1


def noise(x, y):
    i, j = np.floor(x), np.floor(y)
    u, v = smooth(0, 1, x - i), smooth(0, 1, y - j)
    return mix(
        mix(hash2(i, j), hash2(i + 1, j), u),
        mix(hash2(i, j + 1), hash2(i + 1, j + 1), u),
        v,
    )


def turbulence(x, y):
    return (
        0.56 * noise(x, y)
        + 0.28 * noise(x * 2.13 + 9, y * 2.13 + 9)
        + 0.14 * noise(x * 4.37 - 13, y * 4.37 - 13)
        + 0.07 * noise(x * 8.79, y * 8.79)
    )


def directions(width, height):
    x, y = np.meshgrid(
        (np.arange(width) + 0.5) / width, (np.arange(height) + 0.5) / height
    )
    theta, phi = (x - 0.5) * 2 * PI, (0.5 - y) * PI
    return np.sin(theta) * np.cos(phi), np.sin(phi), np.cos(theta) * np.cos(phi)


def sky(width, height, light):
    x, y, z = directions(width, height)
    az = np.arctan2(x, -z)
    horizon = mix(np.array([0.54, 0.82, 0.51]), np.array([0.70, 0.93, 0.64]), light)
    zenith = mix(np.array([0.08, 0.31, 0.19]), np.array([0.16, 0.47, 0.28]), light)
    rgb = mix(horizon, zenith, np.sqrt(saturate(y))[..., None])
    glare = np.maximum(0, (-12 * x + 10 * y - 7 * z) / np.sqrt(293))
    rgb += (
        np.array([1.16, 0.98, 0.60]) * glare[..., None] ** 18
        + np.array([2.8, 2.8, 2]) * smooth(0.9987, 0.9996, glare)[..., None]
    )
    cx, cz = (
        x / np.maximum(0.075, np.abs(y + 0.05)) * 1.8,
        z / np.maximum(0.075, np.abs(y + 0.05)) * 1.8,
    )
    deck = turbulence(cx * 0.62, cz * 0.62)
    detail = turbulence(cx * 2.7 + deck, cz * 2.7 + deck)
    cloud = smooth(0.30, 0.81, deck + 0.17 * detail)[..., None]
    sea = mix(np.array([0.27, 0.39, 0.30]), np.array([0.96, 1.07, 0.87]), cloud)
    rgb = mix(rgb, sea, (1 - smooth(-0.14, 0.016, y))[..., None])
    for i in range(3):
        a, b, s = np.cos(az) * (5 + i * 1.8), np.sin(az) * (5 + i * 1.8), i * 22
        ridge = turbulence(a + s, b + s) + 0.16 * noise(a * 7 + s, b * 7 + s)
        peak = -0.032 - i * 0.053 + (ridge - 0.44) * (0.24 + i * 0.05)
        terrain = (1 - smooth(peak - 0.003, peak + 0.003, y)) * smooth(
            -0.27, -0.075 + i * 0.008, y
        )
        rock = mix(np.array([0.57, 0.73, 0.54]), np.array([0.25, 0.43, 0.29]), i * 0.35)
        rgb = mix(rgb, rock, terrain[..., None] * (0.52 + i * 0.12))
    wisps = smooth(
        0.58,
        0.80,
        turbulence(
            x / np.maximum(0.14, y + 0.23) * 2, z / np.maximum(0.14, y + 0.23) * 7
        ),
    )
    rgb = mix(
        rgb,
        np.array([1.06, 1.15, 0.96]),
        (wisps * 0.48 * smooth(0.04, 0.27, y))[..., None],
    )
    # Filmic display encoding baked once so the sky needs only one texture sample.
    mapped = saturate((rgb * (2.51 * rgb + 0.03)) / (rgb * (2.43 * rgb + 0.59) + 0.14))
    return Image.fromarray(
        np.uint8(
            255
            * np.where(
                mapped < 0.0031308, 12.92 * mapped, 1.055 * mapped ** (1 / 2.4) - 0.055
            )
        )
    )


def probe(x, y, z):
    u, v = np.arctan2(z, x) / (2 * PI) + 0.5, np.arcsin(np.clip(y, -1, 1)) / PI + 0.5
    window = ((u > 0.15) & (u < 0.22) & (v > 0.45) & (v < 0.76)) | (
        (u > 0.58) & (u < 0.77) & (v > 0.68) & (v < 0.73)
    )
    strip = (u > 0.83) & (u < 0.86) & (v > 0.36) & (v < 0.55)
    base = 0.18 + 0.34 * (y + 1) / 2 + 0.19 * np.exp(-7 * np.abs(y))
    sun = 7 * np.maximum(0, (-12 * x + 10 * y - 7 * z) / np.sqrt(293)) ** 180
    rgb = base[..., None] * np.array([0.95, 1, 0.92]) + sun[..., None] * np.array(
        [1, 0.96, 0.87]
    )
    return np.where(
        window[..., None],
        [2.8, 2.95, 2.72],
        np.where(strip[..., None], [1.2, 1.85, 0.48], rgb),
    )


def filtered_probe(width, height, roughness):
    x, y, z = directions(width, height)
    x = -x  # PlayCanvas evaluates cube reflections in this convention.
    if not roughness:
        return probe(x, y, z)
    length = np.maximum(0.00001, np.hypot(x, z))
    tangent = np.stack([z / length, np.zeros_like(x), -x / length], axis=-1)
    axis = np.stack([x, y, z], axis=-1)
    bitangent = np.cross(axis, tangent)
    result = np.zeros_like(axis)
    power = max(1, 2048 / (4**roughness)) if roughness < 7 else 1
    for i in range(96):
        c = ((i + 0.5) / 96) ** (1 / (power + 1))
        r = np.sqrt(1 - c * c)
        d = (
            c * axis
            + r * np.cos(i * 2.399963) * tangent
            + r * np.sin(i * 2.399963) * bitangent
        )
        result += probe(d[..., 0], d[..., 1], d[..., 2])
    return result / 96


def atlas():
    # Fixed PlayCanvas atlas layout, one byte per channel in RGBP HDR encoding.
    # Glossy and diffuse convolution happens during authoring instead of on every game entry.
    pixels = np.zeros((256, 256, 4), dtype=np.uint8)

    def write(x, y, w, h, roughness):
        rgb = np.sqrt(filtered_probe(w, h, roughness))
        peak = np.clip(rgb.max(axis=-1), 1, 8)
        alpha = np.ceil((1 - (peak - 1) / 7) * 255) / 255
        pixels[y : y + h, x : x + w, :3] = np.uint8(
            255 * saturate(rgb / (8 - 7 * alpha[..., None]))
        )
        pixels[y : y + h, x : x + w, 3] = np.uint8(alpha * 255)

    for level in range(6):
        size = 256 >> level
        write(256 - size, 256 - size, size, size // 2, 0)
    for level in range(1, 7):
        size = 256 >> level
        write(0, 256 - size, size, size // 2, level)
    write(64, 192, 32, 16, 7)
    # PNG row zero maps to the first uploaded texel; disable flipY at load.
    Image.fromarray(pixels).save(OUTPUT / "playcanvas-probe.png", optimize=True)


if __name__ == "__main__":
    sky(1536, 768, 0).save(OUTPUT / "playcanvas-sky.webp", quality=89, method=6)
    atlas()
