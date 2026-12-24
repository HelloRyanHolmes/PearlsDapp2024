"""Recolor the owner's exact white overlays using the owner's original hand palettes.

Usage: python scripts/recolor-pearl-overlay.py QUEEN_SUP_PNG PALE_SUP_PNG OVERLAY_DIR
No shape, alpha, lettering, background, or unrelated accessory edits.
"""
import argparse
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
from PIL import Image

def read(path):
    return np.array(Image.open(path).convert("RGBA"))

def palette(queen, pale):
    if queen.shape != pale.shape:
        raise ValueError("Original hand source geometry must match")
    opaque = (queen[..., 3] == 255) & (pale[..., 3] == 255)
    pairs, counts = np.unique(np.column_stack((queen[opaque, :3], pale[opaque, :3])), axis=0, return_counts=True)
    lookup = defaultdict(Counter)
    for pair, count in zip(pairs, counts):
        lookup[tuple(map(int, pair[:3]))][tuple(map(int, pair[3:]))] += int(count)
    confident = {}
    for color, destinations in lookup.items():
        target, count = destinations.most_common(1)[0]
        if count / sum(destinations.values()) >= 0.55:
            confident[color] = target
    assert confident[(251,192,172)] == (253,226,217)
    assert confident[(207,137,123)] == (233,200,194)
    return confident

def convert(white, tan, black, mapping):
    # Restrict to the regions that are different between BOTH archived skin variants.
    # This excludes the original matching lettering, sign, and all transparent pixels.
    mask = ((white[..., :3] != tan[..., :3]).any(axis=2) &
            (white[..., :3] != black[..., :3]).any(axis=2) &
            (white[..., 3] > 0))
    result = white.copy()
    rgb = white[mask, :3]
    unique, inverse = np.unique(rgb, axis=0, return_inverse=True)
    values = unique.copy()
    for i, color in enumerate(unique):
        src = tuple(map(int, color))
        dst = mapping.get(src)
        # Only replace positively verified hand palette colors that lighten into Pale.
        # Do not adjust neutral ink, white sign lettering, or unrelated orange details.
        if dst is not None and dst[1] >= src[1]+4 and dst[2] >= src[2]+4:
            values[i] = dst
    result[mask, :3] = values[inverse]
    assert np.array_equal(result[..., 3], white[..., 3])
    assert np.array_equal(result[~mask], white[~mask])
    assert np.all(result[np.all(white[..., :3] == (251,192,172), axis=2) & mask,:3] == (253,226,217))
    assert np.all(result[np.all(white[..., :3] == (207,137,123), axis=2) & mask,:3] == (233,200,194))
    # Black/white artwork and transparent geometry remain byte-for-byte at pixel level.
    for neutral in [(0,0,0),(255,255,255),(28,27,28)]:
        keep = (white[..., :3] == neutral).all(axis=2)
        assert np.array_equal(result[keep], white[keep])
    return result, int(np.any(result != white, axis=2).sum())

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("queen", type=Path)
    parser.add_argument("pale", type=Path)
    parser.add_argument("overlays", type=Path)
    args = parser.parse_args()
    mapping = palette(read(args.queen), read(args.pale))
    for kind in ("GM", "GN", "LFG"):
        white, tan, black = [read(args.overlays / f"{kind}-{color}.png") for color in ("white","tan","black")]
        result, changed = convert(white, tan, black, mapping)
        assert white.shape == (2008,2008,4)
        output = args.overlays / f"{kind}-pale.png"
        Image.fromarray(result).save(output, optimize=True)
        print(f"{output.name}: {changed:,} exact-palette pixels recolored; alpha/neutral art/all pixels outside mask unchanged")

if __name__ == "__main__":
    main()
