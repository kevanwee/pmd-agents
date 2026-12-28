import csv, hashlib, io, json, re, struct
from pathlib import Path
from PIL import Image
from rescue_maps import REPO, REV, fetch

ROOT=Path(__file__).resolve().parents[1]
CREDIT='Pokemon Mystery Dungeon: Red Rescue Team; original dungeon tilesets, stairs, trap, movement types and wild Pokemon lists, decoded from pinned pret/pmd-red. Later species are sorted by type. Local reference only.'
DATA='https://raw.githubusercontent.com/PokeAPI/pokeapi/c80757193bd0889054e36f4209762360bdaa4b95/data/v2/csv/'
TILE=24
COLUMNS=32
CHUNKS=250
LOOKUP=768*3
LIVE_COLORS=range(160,192)
LONGEST_LOOP=32
SECOND_TYPE=.9
LAST_RECORDED=386
LAST_SPECIES=1025
LEVITATE='26'
STAIRS_DOWN=22
SPIKES=19
MOVEMENT={'MOVEMENT_TYPE_WATER':'swim','MOVEMENT_TYPE_LAVA':'lava','MOVEMENT_TYPE_CHASM':'float','MOVEMENT_TYPE_WALL':'float'}
REPEATS=[(0,0,0,0),(0,1,1,1),(0,-1,0,0),(0,0,-1,0),(0,0,0,-1),(0,-1,-1,-1),(0,1,0,0),(0,0,1,0),(0,0,0,1)]

class Archive:
    def __init__(self, text, table='StartOfDungeonTable'):
        self.table=table
        self.data={};self.pointers={};self.order=[];label=None
        for line in text.splitlines():
            named=re.match(r'([A-Za-z_]\w*):',line)
            if named:
                label=named[1];self.data[label]=bytearray();self.pointers[label]=[];self.order.append(label);continue
            line=line.split('@')[0].strip()
            if label is None: continue
            if line.startswith('.byte'): self.data[label]+=bytes(int(n,0)&255 for n in line[5:].split(',') if n.strip())
            elif line.startswith('.string'): self.data[label]+=re.search(r'"(.*)"',line)[1].encode().decode('unicode_escape').encode('latin1')
            elif line.startswith('.4byte'):
                for target in line[6:].split(','):
                    target=target.strip();self.pointers[label].append(target)
                    self.data[label]+=struct.pack('<I',int(target,0)) if re.fullmatch(r'(0x)?[0-9a-fA-F]+',target) else bytes(4)
    def label_of(self, name):
        table=self.pointers[self.table]
        for key,label in zip(table[::2],table[1::2]):
            if key in self.data and self.data[key].split(b'\0')[0].decode('latin1')==name:
                return self.pointers[label][0] if self.data[label][:4]==b'SIRO' else label
        raise ValueError('No game file '+name)
    def blob(self, name):
        position=self.order.index(self.label_of(name));out=bytes(self.data[self.order[position]])
        while position+1<len(self.order) and (len(out)<8 or out[:4]==b'AT4P' and len(out)<out[5]+out[6]*256):
            position+=1;out+=self.data[self.order[position]]
        return out
    def loops(self, name):
        entries=[bytes(self.data[label]) for label in self.pointers[self.label_of(name)][:len(LIVE_COLORS)]]
        return [(*struct.unpack('<HH',raw[:4]),[tuple(raw[4+n*4:7+n*4]) for n in range(struct.unpack('<H',raw[:2])[0])]) for raw in entries]

def at4p(data):
    end=struct.unpack('<H',data[5:7])[0];repeats=list(data[7:16]);position=18;out=bytearray()
    while position<end:
        control=data[position];position+=1
        for bit in range(7,-1,-1):
            if position>=end: break
            if control>>bit&1: out.append(data[position]);position+=1;continue
            command,low=data[position]>>4,data[position]&15
            if command in repeats:
                a,b,c,d=((low+step)&15 for step in REPEATS[repeats.index(command)])
                out+=bytes([a<<4|b,c<<4|d]);position+=1
            else:
                source=(low<<8)+data[position+1]-0x1000+len(out);position+=2
                for n in range(command+3): out.append(out[source+n])
    return bytes(out)

def color_loops(loops):
    moving=[(count,ticks) for count,ticks,_ in loops if count]
    if not moving: return 1,1
    step=min(ticks for _,ticks in moving)
    return step,min(LONGEST_LOOP,round(max(count*ticks for count,ticks in moving)/step))

def atlas(tiles, cel, cex, palette, loops):
    step,frames=color_loops(loops)
    def color(index, frame):
        if index in LIVE_COLORS and loops[index-LIVE_COLORS[0]][0]:
            count,ticks,colors=loops[index-LIVE_COLORS[0]]
            return colors[frame*step//ticks%count]
        return tuple(palette[index*4:index*4+3]) if index*4+3<=len(palette) else (0,0,0)
    def picture(chunk, frame):
        image=Image.new('RGB',(TILE,TILE));pixels=image.load()
        for part,entry in enumerate(cel[chunk*9:chunk*9+9]):
            for y in range(8):
                for x in range(8):
                    column=7-x if entry&0x400 else x;line=7-y if entry&0x800 else y
                    at=(entry&0x3ff)*32+line*4+column//2
                    value=tiles[at]>>4*(column&1)&15 if at<len(tiles) else 0
                    pixels[part%3*8+x,part//3*8+y]=color((entry>>12)*16+value,frame)
        return image
    used=sorted(set(cex[:LOOKUP]))
    live=[chunk for chunk in used if any((entry>>12)*16 in LIVE_COLORS for entry in cel[chunk*9:chunk*9+9])]
    still=[chunk for chunk in used if chunk not in live]
    cells=[picture(chunk,0) for chunk in still]+[picture(chunk,frame) for chunk in live for frame in range(frames)]
    image=Image.new('RGB',(COLUMNS*TILE,-(-len(cells)//COLUMNS)*TILE))
    for n,cell in enumerate(cells): image.paste(cell,(n%COLUMNS*TILE,n//COLUMNS*TILE))
    number={chunk:n for n,chunk in enumerate(still+live)}
    return image,dict(columns=COLUMNS,still=len(still),live=len(live),frames=frames,frameMs=round(step*1000/60),lookup=[number[chunk] for chunk in cex[:LOOKUP]])

def indexed(image):
    colors=image.getcolors(256)
    if not colors: return image
    number={color:n for n,(_,color) in enumerate(colors)}
    small=Image.new('P',image.size);small.putpalette([part for color in number for part in color]);small.putdata([number[color] for color in image.getdata()])
    return small

def picture(text, number):
    source=Archive(text);tiles=source.data['trappat'];colors=source.data['gUnknown_84F4520']
    image=Image.new('RGBA',(TILE,TILE));pixels=image.load()
    for part in range(9):
        start=4+(number*9+part)*32
        for y in range(8):
            for x in range(8):
                value=tiles[start+y*4+x//2]>>4*(x&1)&15
                if value: pixels[part%3*8+x,part//3*8+y]=(*colors[value*4:value*4+3],255)
    return image

def movement_types(monsters):
    types={}
    for monster in monsters:
        dex=monster['dexInternal'][0]
        if 1<=dex<=LAST_RECORDED: types.setdefault(f'{dex:04d}',MOVEMENT.get(monster.get('movementType'),'walk'))
    return types

def plain(name):
    return re.sub(r'[^A-Z0-9]','',name.upper())

def rows(text):
    return [row for row in csv.DictReader(io.StringIO(text))]

def residents(config, found, species_csv, types_csv, names_csv):
    species=[row for row in rows(species_csv) if int(row['id'])<=LAST_SPECIES]
    dex={plain(row['identifier']):int(row['id']) for row in species}
    ordinary=[int(row['id']) for row in species if row['is_legendary']=='0' and row['is_mythical']=='0']
    named={row['id']:row['identifier'] for row in rows(names_csv)};types={}
    for row in sorted(rows(types_csv),key=lambda row:int(row['slot'])): types.setdefault(int(row['pokemon_id']),[]).append(named[row['type_id']])
    living={dungeon['id']:{dex[plain(p['species'].removeprefix('MONSTER_'))] for table in found[dungeon['id']] for p in table['pokemon'] if p['probability']>0}&set(ordinary) for dungeon in config}
    recorded=set().union(*living.values())
    for number in ordinary:
        if number in recorded: continue
        fit={dungeon['id']:sum(dungeon['types'].get(kind,0)*(SECOND_TYPE if place else 1) for place,kind in enumerate(types[number])) for dungeon in config}
        for home,score in fit.items():
            if score==max(fit.values()): living[home].add(number)
    return {home:sorted(numbers) for home,numbers in living.items()}

def levitating(text):
    return sorted({int(row['pokemon_id']) for row in csv.DictReader(io.StringIO(text)) if row['ability_id']==LEVITATE and int(row['pokemon_id'])<=LAST_SPECIES})

def export(out, cache):
    out=Path(out);out.mkdir(parents=True,exist_ok=True);sources=[]
    def text(base, path):
        raw=fetch(Path(cache)/Path(path).parent,base+path)
        sources.append(dict(url=base+path,file=path,sha256=hashlib.sha256(raw).hexdigest()))
        return raw.decode('utf-8')
    config=json.loads((ROOT/'assets/dungeons.json').read_text(encoding='utf-8'))
    archive=Archive(text(REPO,'data/dungeon_sbin.s'))
    monsters=json.loads(text(REPO,'data/monster/monster_data.json'));monsters=monsters if isinstance(monsters,list) else next(iter(monsters.values()))
    result=dict(version=1,revision=REV,credit=CREDIT,dungeons=[],tilesets={},stairs='dungeons/stairs.png',trap='dungeons/trap.png',movement=movement_types(monsters),levitates=levitating(text(DATA,'pokemon_abilities.csv')))
    pictures=text(REPO,'data/dungeon/trappat.inc');written=['dungeons.json','stairs.png','trap.png']
    for name,number in (('stairs',STAIRS_DOWN),('trap',SPIKES)): picture(pictures,number).save(out/f'{name}.png',optimize=True)
    found={dungeon['id']:[table for region in dungeon['regions'] for table in json.loads(text(REPO,f'data/dungeon/{region}/pokemon_found.json'))['tables']] for dungeon in config}
    living=residents(config,found,*(text(DATA,name) for name in ('pokemon_species.csv','pokemon_types.csv','types.csv')))
    for dungeon in config:
        number=dungeon['tileset'];name=f'b{number:02d}'
        cel=struct.unpack(f'<{CHUNKS*9}H',at4p(archive.blob(name+'cel'))[:CHUNKS*18])
        image,meta=atlas(at4p(archive.blob(name+'fon')),cel,at4p(archive.blob(name+'cex')),archive.blob(name+'pal'),archive.loops(name+'canm'))
        indexed(image).save(out/f'{number}.png',optimize=True);written.append(f'{number}.png')
        result['tilesets'][str(number)]=dict(file=f'dungeons/{number}.png',**meta)
        result['dungeons'].append(dict(id=dungeon['id'],name=dungeon['name'],tileset=str(number),pools=dungeon['pools'],wild=living[dungeon['id']]))
    (out/'dungeons.json').write_text(json.dumps(result,separators=(',',':'))+'\n',encoding='utf-8')
    return dict(sources=sources,files=written)
