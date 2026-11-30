"""Validate the Iria master sprites and build lossless runtime atlases."""
import argparse
import hashlib
import json
from pathlib import Path
import tempfile

from PIL import Image

FRAME_COUNTS = {
    "idle": 16, "walk": 16, "run": 16, "jump": 20, "combat-idle": 16,
    "combo-01": 36, "combo-02": 40, "combo-03": 48, "draw-sword": 12,
    "sheath-sword": 12, "block": 12, "damage": 12, "dodge": 16, "death": 24,
}
MASTER_SIZE = 512
ATLAS_LIMIT = 4096
PADDING = 2
QUALITIES = {"ultra": 512, "high": 256, "low": 128}


def direction_label(index):
    angle = index * 22.5
    return f"d{int(angle):03d}" + ("p5" if index % 2 else "")


def frame_name(action, direction, number):
    return f"warrior_{action.replace('-', '')}_{direction}_f{number:03d}.png"


def validate_frames(source):
    errors = []
    digests = {}
    frames = []
    for action, count in FRAME_COUNTS.items():
        expected = set()
        for direction in range(16):
            for number in range(1, count + 1):
                name = frame_name(action, direction_label(direction), number)
                path = source / action / name
                expected.add(path)
                try:
                    with Image.open(path) as image:
                        if (image.format != "PNG" or image.mode != "RGBA"
                                or image.size != (MASTER_SIZE, MASTER_SIZE) or image.n_frames != 1):
                            raise ValueError("cal un PNG RGBA de 512 × 512")
                        bounds = image.getchannel("A").getbbox()
                        if not bounds:
                            raise ValueError("el fotograma és completament transparent")
                        if any(coordinate in (0, MASTER_SIZE) for coordinate in bounds):
                            raise ValueError("l’art toca el marge del fotograma")
                        # Invisible RGB data should not make duplicated sprites appear unique.
                        visible = Image.new("RGBA", image.size)
                        visible.alpha_composite(image)
                        digest = hashlib.sha256(visible.tobytes()).digest()
                        if digest in digests:
                            raise ValueError(f"fotograma duplicat de {digests[digest]}")
                        digests[digest] = path.name
                        frames.append((action, direction, number, path))
                except (OSError, ValueError) as error:
                    errors.append(f"{path}: {error}")
        for extra in sorted(set((source / action).glob("*.png")) - expected):
            errors.append(f"{extra}: fotograma inesperat")
    if errors:
        raise ValueError("\n".join(errors[:20]) + f"\nErrors totals: {len(errors)}.")
    return frames


class Atlas:
    def __init__(self, directory, prefix):
        self.directory = directory
        self.prefix = prefix
        self.page = 0
        self.reset()

    def reset(self):
        self.image = Image.new("RGBA", (ATLAS_LIMIT, ATLAS_LIMIT))
        self.x = self.y = self.row_height = self.used_width = self.used_height = 0

    @property
    def filename(self):
        return f"{self.prefix}-{self.page:02d}.png"

    def finish_page(self):
        if self.used_height:
            bounds = (0, 0, self.used_width, self.used_height)
            self.image.crop(bounds).save(self.directory / self.filename)
            self.page += 1

    def add(self, sprite):
        width, height = (dimension + 2 * PADDING for dimension in sprite.size)
        if self.x + width > ATLAS_LIMIT:
            self.x = 0
            self.y += self.row_height
            self.row_height = 0
        if self.y + height > ATLAS_LIMIT:
            self.finish_page()
            self.reset()
        x, y = self.x + PADDING, self.y + PADDING
        self.image.paste(sprite, (x, y))
        self.x += width
        self.used_width = max(self.used_width, self.x)
        self.row_height = max(self.row_height, height)
        self.used_height = self.y + self.row_height
        return {"atlas": self.filename, "rect": [x, y, *sprite.size]}


def package(frames, output):
    atlas_root = output / "atlases"
    atlas_root.mkdir()
    manifest = {
        "directions": [index * 22.5 for index in range(16)],
        "frameCounts": FRAME_COUNTS,
        "qualities": {},
    }
    for quality, size in QUALITIES.items():
        manifest["qualities"][quality] = {"canvasSize": size, "animations": {}}
        animations = manifest["qualities"][quality]["animations"]
        for action in FRAME_COUNTS:
            # One animation per atlas group keeps unrelated actions out of GPU memory.
            atlas = Atlas(atlas_root, f"{quality}-{action}")
            animations[action] = [[] for _ in range(16)]
            individual = output / "sprites" / quality / action
            individual.mkdir(parents=True)
            for _, direction, number, path in (frame for frame in frames if frame[0] == action):
                with Image.open(path) as master:
                    sprite = (master.copy() if size == MASTER_SIZE else
                              master.resize((size, size), Image.Resampling.NEAREST))
                bounds = sprite.getchannel("A").getbbox()
                if not bounds:
                    raise ValueError(f"{path}: el sprite desapareix a qualitat {quality}")
                left, top, right, bottom = bounds
                sprite.save(individual / path.name)
                entry = atlas.add(sprite.crop((left, top, right, bottom)))
                entry.update(frame=number, offset=[left, top])
                animations[action][direction].append(entry)
            atlas.finish_page()
    metadata = output / "metadata"
    metadata.mkdir()
    (metadata / "atlas-layout.json").write_text(json.dumps(manifest, separators=(",", ":")) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("masters", type=Path, help="directory with the fourteen animation subdirectories")
    parser.add_argument("--output", type=Path, help="new directory for all PNG variants, atlases and atlas layout")
    args = parser.parse_args()
    try:
        if args.output and args.output.exists():
            raise ValueError(f"la destinació ja existeix: {args.output}")
        frames = validate_frames(args.masters)
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=args.output.parent) as temp:
                staged = Path(temp) / "sprites-output"
                staged.mkdir()
                package(frames, staged)
                staged.rename(args.output)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    print(f"{len(frames)} fotogrames PNG validats.")


if __name__ == "__main__":
    main()
