import hashlib, urllib.request
from pathlib import Path

REV = 'fc85040831b248ecb690a71898010fe837091613'
BASE = f'https://raw.githubusercontent.com/pret/pmd-sky/{REV}/files/'
CACHE = Path(__file__).resolve().parents[1] / 'artifacts/sky-sources'

def cache_name(rel):
    return rel.replace('/', '_')

def fetch(rel, cache=None):
    path = Path(cache or CACHE) / cache_name(rel)
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urllib.request.urlopen(BASE + rel, timeout=60).read())
    raw = path.read_bytes()
    return raw, dict(url=BASE + rel, file=path.name, sha256=hashlib.sha256(raw).hexdigest())
