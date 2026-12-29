"""Refresh only scenery in an existing local pack, preserving Pokemon and preferences.

All 57 Red Rescue Team Friend Areas are decoded from pinned pret/pmd-red data. The Explorers of Sky areas
(pinned pret/pmd-sky data) also import when skytemple-files is installed (Python 3.10-3.13).
"""
import hashlib, json
from pathlib import Path
from rescue_scenery import export, MAPS
from rescue_maps import export as export_any
from sky_cache import BASE as SKY_BASE, cache_name
from rescue_moves import export as export_moves
from rescue_dungeons import export as export_dungeons
from rescue_ui import export as export_ui
ROOT=Path(__file__).resolve().parents[1]
CREDIT='Pokemon Mystery Dungeon: Red Rescue Team; original game artwork, decoded from pinned pret/pmd-red map data. Local reference only.'
SKY_CREDIT='Pokemon Mystery Dungeon: Explorers of Sky; original game artwork, decoded from pinned pret/pmd-sky map data. Local reference only.'
MANIFEST_LIMIT=16_000_000
KEYS=['BOUNTIFUL_SEA','TREASURE_SEA','SERENE_SEA','DEEP_SEA_FLOOR','DEEP_SEA_CURRENT','SEAFLOOR_CAVE','SHALLOW_BEACH','MT_DEEPGREEN','MT_CLEFT','MT_MOONVIEW','RAINBOW_PEAK',
      'WILD_PLAINS','BEAU_PLAINS','SKY_BLUE_PLAINS','SAFARI','SCORCHED_PLAINS','SACRED_FIELD','MIST_RISE_FOREST','FLYAWAY_FOREST','OVERGROWN_FOREST','ENERGETIC_FOREST',
      'MUSHROOM_FOREST','HEALING_FOREST','TRANSFORM_FOREST','SECRETIVE_FOREST','RUB_A_DUB_RIVER','TADPOLE_POND','TURTLESHELL_POND','MYSTIC_LAKE','WATERFALL_LAKE',
      'PEANUT_SWAMP','POISON_SWAMP','ECHO_CAVE','CRYPTIC_CAVE','DRAGON_CAVE','BOULDER_CAVE','JUNGLE','DECREPIT_LAB','MT_DISCIPLINE','THUNDER_MEADOW','POWER_PLANT',
      'CRATER','FURNACE_DESERT','AGED_CHAMBER_AN','AGED_CHAMBER_O_EXCLAIM','ANCIENT_RELIC','DARKNESS_RIDGE','FRIGID_CAVERN','ICE_FLOE_BEACH','VOLCANIC_PIT',
      'STRATOS_LOOKOUT','RAVAGED_FIELD','MAGNETIC_QUARRY','LEGENDARY_ISLAND','SOUTHERN_ISLAND','ENCLOSED_ISLAND','FINAL_ISLAND']

def key_of(area_id):
    """pret's FRIEND_AREA_* name for an area id (ids are the names without underscores, lower case)."""
    return next(k for k in KEYS if k.replace('_','').lower()==area_id)

def receipt(source):
    name=source.get('file') or source['url'].rsplit('/',1)[1]
    return dict(file='sources/scenery/'+name,source=source['url'],sha256=source['sha256'],distribution='local-reference-only',changes='Unmodified native map data')

def save_manifest(path, manifest):
    text=json.dumps(manifest,separators=(',',':'))+'\n'
    if len(text.encode('utf-8'))>MANIFEST_LIMIT: raise ValueError('The manifest would be too large to load; the existing one is unchanged')
    temp=path.with_suffix('.json.tmp');temp.write_text(text,encoding='utf-8',newline='\n');temp.replace(path)

def kept_sky(manifest):
    return [m for m in manifest.get('maps',[]) if m['credit']==SKY_CREDIT]

def kept_receipts(receipts, replaced):
    kept={}
    for record in receipts:
        if record['file'].startswith('sources/scenery/') and record['source'].startswith(SKY_BASE):
            record=dict(record,file='sources/scenery/'+cache_name(record['source'].removeprefix(SKY_BASE)))
        if record['file'] not in replaced: kept[record['file']]=record
    return list(kept.values())

def import_scenery(out, manifest):
    out=Path(out); maps=[]; records=[]
    areas=json.loads((ROOT/'assets/friend-areas.json').read_text(encoding='utf-8'))
    names={a['id']:a['name'] for a in areas}
    names.update(transformforest='Transform Forest',thundermeadow='Thunder Meadow')
    def add(area, result, credit):
        layers=[dict(file='maps/'+l['src'],credit=credit,**{k:v for k,v in l.items() if k!='src'}) for l in result['layers']]
        maps.append(dict(id={'transformforest':'forest','thundermeadow':'meadow'}.get(area,area),name=names[area],subtitle='Original Friend Area',file='maps/'+result['background'],width=result['size'][0],height=result['size'][1],credit=credit,layers=layers))
        for source in result['sources']:
            records.append(receipt(source))
        for filename in [result['background'],area+'-source.json']+[l['src'] for l in result['layers']]:
            records.append(dict(file='maps/'+filename,source=result['sources'][0]['url'],sha256=hashlib.sha256((out/'maps'/filename).read_bytes()).hexdigest(),distribution='local-reference-only',changes='Decoded tiles, RGB555 palette cycles, tile animation and native frame durations; source hashes in map receipt'))
    for area in MAPS:
        add(area,export(area,out/'maps',out/'sources/scenery'),CREDIT)
    # The remaining Rescue Team areas: tile animation and layered maps need the fuller decoder.
    for area in areas:
        if area['id'] in MAPS or area.get('map'): continue
        add(area['id'],export_any(key_of(area['id']),area['id'],out/'maps',out/'sources/scenery'),CREDIT)
    try:
        from sky_scenery import export as export_sky
    except ImportError:
        maps+=kept_sky(manifest)
        print('Explorers of Sky areas not refreshed: install skytemple-files (Python 3.10-3.13) to import them. Existing ones are kept.')
    else:
        for area in areas:
            if area.get('map'): add(area['id'],export_sky(area['map'],area['id'],out/'maps',out/'sources/scenery'),SKY_CREDIT)
    moves=export_moves(out/'moves',out/'sources/moves')
    manifest['moves']='moves/moves.json'
    records+=[dict(file='sources/moves/'+source['file'],source=source['url'],sha256=source['sha256'],distribution='local-reference-only',changes='Unmodified native move data') for source in moves['sources']]
    for filename in moves['files']:
        records.append(dict(file='moves/'+filename,source=moves['sources'][0]['url'],sha256=hashlib.sha256((out/'moves'/filename).read_bytes()).hexdigest(),distribution='local-reference-only',changes='Decoded effect frames, palettes and native frame durations'))
    dungeons=export_dungeons(out/'dungeons',out/'sources/dungeons')
    manifest['dungeons']='dungeons/dungeons.json'
    records+=[dict(file='sources/dungeons/'+source['file'],source=source['url'],sha256=source['sha256'],distribution='local-reference-only',changes='Unmodified native dungeon data') for source in dungeons['sources']]
    for filename in dungeons['files']:
        records.append(dict(file='dungeons/'+filename,source=dungeons['sources'][0]['url'],sha256=hashlib.sha256((out/'dungeons'/filename).read_bytes()).hexdigest(),distribution='local-reference-only',changes='Decoded tiles, palettes, palette loops and game data'))
    ui=export_ui(out/'ui',out/'sources/ui')
    manifest['ui']='ui/ui.json'
    records+=[dict(file='sources/ui/'+source['file'],source=source['url'],sha256=source['sha256'],distribution='local-reference-only',changes='Unmodified native menu data') for source in ui['sources']]
    for filename in ui['files']:
        records.append(dict(file='ui/'+filename,source=ui['sources'][0]['url'],sha256=hashlib.sha256((out/'ui'/filename).read_bytes()).hexdigest(),distribution='local-reference-only',changes='Decoded window frames, cursors, icons and font shapes'))
    replaced={r['file'] for r in records}
    manifest['files']=kept_receipts(manifest.get('files',[]),replaced)+records
    # Keep stable ids for existing saved scene preferences.
    manifest['maps']=sorted(maps,key=lambda m:(0 if m['id']=='meadow' else 1 if m['id']=='forest' else 2))
    return manifest

if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser();parser.add_argument('--output',default=str(ROOT/'assets/local'));args=parser.parse_args();out=Path(args.output)
    path=out/'manifest.json';manifest=import_scenery(out,json.loads(path.read_text(encoding='utf-8')))
    save_manifest(path,manifest)
    print(f"Imported {len(manifest['maps'])} native Friend Areas and {len(list((out/'moves').glob('*.png')))} move effects and {len(list((out/'dungeons').glob('[0-9]*.png')))} dungeon tilesets and the menu artwork; existing Pokemon preserved.")
