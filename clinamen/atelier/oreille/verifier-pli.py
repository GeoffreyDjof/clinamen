"""Independent PCM24 check on the distributed files; standard library only."""
import json
from pathlib import Path
import sys
import wave

root = Path(sys.argv[1] if len(sys.argv) > 1 else 'tirage')
meta = json.loads((root / 'tirage.json').read_text())

def open_pcm(stem):
    with wave.open(str(root / (stem + '.wav')), 'rb') as f:
        assert (f.getnchannels(), f.getsampwidth(), f.getframerate()) == (1, 3, 24000)
        return f.readframes(f.getnframes())

def values(data):
    return (int.from_bytes(data[i:i+3], 'little', signed=True) for i in range(0, len(data), 3))

master = open_pcm('L-oreille-que-tu-m-as-laissee')
parts = [open_pcm(k) for k in ('empreinte', 'temoin', 'reste')]
for k, data in zip(('empreinte', 'temoin', 'reste'), parts):
    a, b = meta['spans'][k]
    assert master[a*24*3:b*24*3] == data
null = open_pcm('temoin-nul')
assert len(null) == len(parts[0]) and not any(null)
error = max(abs((a-b)-r) for a,b,r in zip(*(values(d) for d in parts)))
# Two quantisations, plus one Float32 subtraction before the PCM24 conversion.
assert error <= 1, error
assert len(master) == meta['ms'] * 24 * 3 and meta['frames'] * 40 == meta['ms']
print(f"Trois prises identiques à leur passage dans le master ; soustraction à {error} LSB "
      f"sur {len(null)//3} échantillons ; témoin nul exact ; {meta['ms']/1000:.2f} s.")
