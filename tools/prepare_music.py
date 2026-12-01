"""Decode the player's own three MO3 modules to local WAV cues with libopenmpt.

No converted audio is redistributed. Requires a locally installed libopenmpt.
Run against the extracted original installation before selecting its folder.
"""
import argparse
import ctypes as C
import ctypes.util
import json
from pathlib import Path
import wave
import sys
import hashlib

# Source: WinFishApp.cpp RemapMusicTrack/StartGameMusic, Board::StartMusic.
# Loop destinations were checked against the supplied Steam MO3 modules.
CUES = {
    "tank1": ("Insaniq2", 0, 2),
    "tank2": ("Insaniq2", 12, 13),
    "tank3": ("Insaniq2", 25, 26),
    "tank4": ("Insaniq2", 37, 37),
    "menu": ("Insaniq2", 45, 45),
    "hatch": ("Insaniq2", 49, 45),
    "story": ("Insaniq2", 50, 50),
    "bonus": ("Insaniq2", 58, 63),
    "warning": ("Alien", 0, 0),
    "battle": ("Alien", 1, 6),
    "battle-resume": ("Alien", 3, 6),
    "lullaby": ("Lullaby", 0, 1),
}

def library(path):
    name = path or ctypes.util.find_library("openmpt")
    if not name:
        raise SystemExit("libopenmpt not found. Install it locally, or supply --library /path/to/libopenmpt.")
    lib = C.CDLL(name)
    def bind(name, result, args):
        fn = getattr(lib, "openmpt_module_" + name)
        fn.restype, fn.argtypes = result, args
        return fn
    return (
        bind("create_from_memory", C.c_void_p, [C.c_void_p, C.c_size_t, C.c_void_p, C.c_void_p, C.c_void_p]),
        bind("destroy", None, [C.c_void_p]),
        bind("get_num_orders", C.c_int32, [C.c_void_p]),
        bind("set_position_order_row", C.c_double, [C.c_void_p, C.c_int32, C.c_int32]),
        bind("get_current_order", C.c_int32, [C.c_void_p]),
        bind("set_repeat_count", C.c_int, [C.c_void_p, C.c_int32]),
        bind("read_interleaved_stereo", C.c_size_t, [C.c_void_p, C.c_int32, C.c_size_t, C.POINTER(C.c_int16)]),
    )

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game_root", type=Path)
    parser.add_argument("--library", help="Explicit libopenmpt shared library path")
    parser.add_argument("--rate", type=int, default=44100, choices=[22050, 44100, 48000])
    args = parser.parse_args()
    create, destroy, count, seek, order, repeat, read = library(args.library)
    directory = args.game_root / "music"
    files = {p.name.lower(): p for p in directory.iterdir() if p.is_file()} if directory.is_dir() else {}
    output = directory / "web"
    output.mkdir(parents=True, exist_ok=True)
    source_hashes = {}
    clips = {}
    manifest = {}
    for cue, (module_name, start, loop) in CUES.items():
        source = files.get(module_name.lower() + ".mo3")
        if not source:
            raise SystemExit("Missing original module: " + module_name + ".mo3")
        data = source.read_bytes()
        if not data.startswith(b"MO3") or len(data) > 64 * 1024 * 1024:
            raise SystemExit("Unexpected module: " + str(source))
        source_hashes[module_name] = hashlib.sha256(data).hexdigest()
        for entry in (start, loop):
            filename = f"{module_name.lower()}-{entry}.wav"
            if filename in clips:
                continue
            # Fresh decoder for each entry avoids previous decoder state.
            memory = C.create_string_buffer(data)
            mod = create(memory, len(data), None, None, None)
            if not mod:
                raise SystemExit("libopenmpt cannot decode " + str(source))
            temporary = output / (filename + ".tmp")
            try:
                if entry >= count(mod):
                    raise RuntimeError("Module does not contain expected order")
                seek(mod, entry, 0)
                if order(mod) != entry:
                    raise RuntimeError("Could not seek to expected module order")
                repeat(mod, 0)
                frames = 0
                peak = 0
                block = (C.c_int16 * (2048 * 2))()
                with wave.open(str(temporary), "wb") as wav:
                    wav.setnchannels(2)
                    wav.setsampwidth(2)
                    wav.setframerate(args.rate)
                    while True:
                        n = read(mod, args.rate, 2048, block)
                        if not n:
                            break
                        frames += n
                        if frames > args.rate * 300:
                            raise RuntimeError("Module segment exceeded five-minute bound")
                        peak = max(peak, max(abs(block[i]) for i in range(n*2)))
                        if sys.byteorder == "little":
                            raw = C.string_at(block, n*4)
                        else:
                            import struct
                            raw = struct.pack("<" + "h"*(n*2), *block[:n*2])
                        wav.writeframesraw(raw)
                if not frames or not peak:
                    raise RuntimeError("Decoded music segment is silent")
                temporary.replace(output / filename)
                clips[filename] = {"frames": frames, "seconds": frames/args.rate, "peak": peak, "order": entry, "module": module_name}
                print(filename, f"{frames/args.rate:.2f}s", flush=True)
            finally:
                destroy(mod)
                temporary.unlink(missing_ok=True)
        manifest[cue] = {"intro": f"{module_name.lower()}-{start}.wav", "loop": f"{module_name.lower()}-{loop}.wav"}
    (output / "manifest.json").write_text(json.dumps({"format":"winfish-local-music","version":1,"rate":args.rate,"sourceSha256":source_hashes,"cues":manifest,"clips":clips},indent=2)+"\n",encoding="utf-8")
    print("Prepared", len(clips), "local clips. Select the game root again in WinFish Web.")

if __name__ == "__main__":
    main()
