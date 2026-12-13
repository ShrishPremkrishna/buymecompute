"""Decode every gallery variant and check size, transparency, and edge artifacts."""
import json
from pathlib import Path
import struct
import subprocess
import sys


def edge_stripes(alpha, width, height):
    sides = {
        "left": (height, width, lambda axis, depth: axis * width + depth),
        "right": (height, width, lambda axis, depth: axis * width + width - 1 - depth),
        "top": (width, height, lambda axis, depth: depth * width + axis),
        "bottom": (width, height, lambda axis, depth: (height - 1 - depth) * width + axis),
    }
    defects = []
    for side, (length, thickness, offset) in sides.items():
        if thickness < 3:
            continue
        max_depth = min(8, thickness - 1)
        occupied = {(axis, depth) for axis in range(length) for depth in range(max_depth)
                    if alpha[offset(axis, depth)] >= 3}
        for axis in range(length):
            seed = axis, 0
            if seed not in occupied:
                continue
            occupied.remove(seed)
            queue = [seed]
            positions = set()
            connects_to_art = False
            for position, depth in queue:
                positions.add(position)
                for adjacent in range(max(0, position - 1), min(length, position + 2)):
                    if depth + 1 == max_depth and alpha[offset(adjacent, max_depth)] >= 3:
                        connects_to_art = True
                    for neighbor_depth in range(max(0, depth - 1), min(max_depth, depth + 2)):
                        neighbor = adjacent, neighbor_depth
                        if neighbor in occupied:
                            occupied.remove(neighbor)
                            queue.append(neighbor)
            if not connects_to_art and len(positions) >= 0.95 * length:
                defects.append(f"{side}: detached edge pixels span {len(positions)}/{length}")
    return defects


def fixtures():
    good = bytearray(48 * 40)
    for y in range(5, 35):
        for x in range(10, 35):
            good[y * 48 + x] = 255
    stripe = bytearray(good)
    for y in range(40):
        stripe[y * 48 + 47] = 10
    assert edge_stripes(good, 48, 40) == []
    assert edge_stripes(stripe, 48, 40) == ["right: detached edge pixels span 40/40"]
    for x in range(25, 47):
        stripe[20 * 48 + x] = 255
    assert edge_stripes(stripe, 48, 40) == []
    horizontal = bytearray(good)
    horizontal[:48] = bytes([31]) * 48
    assert edge_stripes(horizontal, 48, 40) == ["top: detached edge pixels span 48/48"]


def decode(file, dimensions):
    data = file.read_bytes()
    if file.suffix == ".png":
        assert data[:8] == b"\x89PNG\r\n\x1a\n", f"{file.name}: invalid PNG"
        width, height = struct.unpack(">II", data[16:24])
    else:
        assert data[:4] == b"RIFF" and data[8:16] == b"WEBPVP8L" and data[20] == 0x2f, f"{file.name}: expected lossless WebP"
        packed = int.from_bytes(data[21:25], "little")
        width, height = (packed & 0x3fff) + 1, ((packed >> 14) & 0x3fff) + 1
    assert (width, height) == dimensions, f"{file.name}: {width}×{height} disagrees with manifest"
    rgba = subprocess.check_output([
        "ffmpeg", "-v", "error", "-threads", "1", "-i", str(file),
        "-frames:v", "1", "-threads", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
    ])
    assert len(rgba) == width * height * 4, f"{file.name}: unexpected decoded frame size"
    return rgba


def examine(file, dimensions, scale):
    width, height = dimensions
    rgba = decode(file, dimensions)
    alpha = rgba[3::4]
    assert max(alpha) > 64, f"{file.name}: missing visible art"
    assert not any(alpha[:scale * width]) and not any(alpha[-scale * width:]), f"{file.name}: opaque top or bottom border"
    assert not any(any(alpha[x::width]) for x in (*range(scale), *range(width - scale, width))), f"{file.name}: opaque side border"
    # Trim only the outer gutter for the stripe probe so a padded stripe still fails.
    left = next(x for x in range(width) if any(alpha[x::width]))
    right = next(x for x in reversed(range(width)) if any(alpha[x::width]))
    top = next(y for y in range(height) if any(alpha[y * width:(y + 1) * width]))
    bottom = next(y for y in reversed(range(height)) if any(alpha[y * width:(y + 1) * width]))
    content = b"".join(alpha[y * width + left:y * width + right + 1] for y in range(top, bottom + 1))
    defects = edge_stripes(content, right - left + 1, bottom - top + 1)
    assert not defects, f"{file.name}: {', '.join(defects)}"
    return rgba


def main():
    folder = Path(sys.argv[1]) / "gallery"
    manifest = json.loads(sys.argv[2])
    hires = json.loads(sys.argv[3])
    fixtures()
    legacy_variants = (("{name}.png", 2), ("4x/{name}.png", 4), ("preview/{name}.webp", 1), ("preview/{name}@2x.webp", 2))
    hires_variants = (("6x/{name}.png", 6), ("preview-v3/{name}.webp", 1),
                      ("preview-v3/{name}@2x.webp", 2), ("preview-v3/{name}@3x.webp", 3))
    expected = {template.format(name=name) for template, _ in legacy_variants + hires_variants for name in manifest}
    files = {p.relative_to(folder).as_posix() for p in folder.rglob("*") if p.suffix in (".png", ".webp")}
    results = [dict(name="All 448 gallery assets are covered by the manifests",
                    pass_=len(files) == 448 and files == expected and hires.keys() == manifest.keys())]
    for name, (width, height) in manifest.items():
        label = f"Gallery {name} variants decode with the right dimensions and clean edges"
        try:
            normal, _, _, preview = (
                examine(folder / template.format(name=name), (width * scale, height * scale), scale)
                for template, scale in legacy_variants
            )
            assert normal[3::4] == preview[3::4], "Lossless 2× preview alpha differs from PNG"
            assert all(not normal[i + 3] or normal[i:i + 3] == preview[i:i + 3]
                       for i in range(0, len(normal), 4)), "Lossless 2× preview has different visible pixels"
            master_width, master_height = hires[name]
            for template, scale in hires_variants:
                examine(folder / template.format(name=name), (master_width * scale, master_height * scale), scale)
            results.append(dict(name=label, pass_=True))
        except (OSError, ValueError, AssertionError, IndexError, KeyError, struct.error, subprocess.SubprocessError) as error:
            results.append(dict(name=label, pass_=False, detail=str(error)))
    print(json.dumps([dict({k: v for k, v in item.items() if k != "pass_"}, **{"pass": item["pass_"]})
                      for item in results]))


if __name__ == "__main__":
    main()
