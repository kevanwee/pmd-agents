import argparse, hashlib, json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
CREDIT='Pokemon Mystery Dungeon: Explorers of Sky; original game artwork, decoded from pinned pret/pmd-sky map data. Local reference only.'
DECODED='Decoded tiles, palette cycles, tile animation and native frame durations; source hashes in map receipt'
MANIFEST_LIMIT=16_000_000

def receipt(file, source, digest, changes):
    return dict(file=file,source=source,sha256=digest,distribution='local-reference-only',changes=changes)

def place(area, result):
    layers=[dict(file='maps/'+layer['src'],credit=CREDIT,**{key:value for key,value in layer.items() if key!='src'}) for layer in result['layers']]
    return dict(id=area['id'],name=area['name'],subtitle='Original Friend Area',file='maps/'+result['background'],width=result['size'][0],height=result['size'][1],credit=CREDIT,layers=layers)

def with_places(manifest, places, receipts):
    ids={entry['id'] for entry in places};files={entry['file']:entry for entry in manifest.get('files',[])+receipts}
    return dict(manifest,maps=[entry for entry in manifest['maps'] if entry['id'] not in ids]+places,files=list(files.values()))

def save_manifest(path, manifest):
    text=json.dumps(manifest,separators=(',',':'))+'\n'
    if len(text.encode('utf-8'))>MANIFEST_LIMIT: raise ValueError('The manifest would be too large to load; the existing one is unchanged')
    temp=path.with_suffix('.json.tmp');temp.write_text(text,encoding='utf-8',newline='\n');temp.replace(path)

if __name__=='__main__':
    from sky_scenery import export
    parser=argparse.ArgumentParser();parser.add_argument('--output',default=str(ROOT/'assets/local'));out=Path(parser.parse_args().output)
    path=out/'manifest.json';manifest=json.loads(path.read_text(encoding='utf-8'));places=[];receipts=[]
    for area in json.loads((ROOT/'assets/friend-areas.json').read_text(encoding='utf-8')):
        if not area.get('map'): continue
        result=export(area['map'],area['id'],out/'maps',out/'sources/scenery');places.append(place(area,result));print('Added '+area['name'],flush=True)
        receipts+=[receipt('sources/scenery/'+source['file'],source['url'],source['sha256'],'Unmodified native map data') for source in result['sources']]
        receipts+=[receipt('maps/'+name,result['sources'][0]['url'],hashlib.sha256((out/'maps'/name).read_bytes()).hexdigest(),DECODED) for name in [result['background'],area['id']+'-source.json',*(layer['src'] for layer in result['layers'])]]
    save_manifest(path,with_places(manifest,places,receipts))
