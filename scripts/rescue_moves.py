import hashlib, io, json, re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
from rescue_maps import REPO, REV, fetch

EFFECT_COUNT=448
CREDIT='Pokemon Mystery Dungeon: Red Rescue Team; original move effects and move data, decoded from pinned pret/pmd-red. Local reference only.'
BACKGROUND=4
OWN_PALETTE=14
CANVAS=192
KEEPS_PALETTE=0x400
SIZES={0:[(1,1),(2,2),(4,4),(8,8)],1:[(2,1),(4,1),(4,2),(8,4)],2:[(1,2),(1,4),(2,4),(4,8)]}
BODIES={1:'Attack',2:'Strike',3:'Shoot',8:'Swing',9:'Double',10:'Hop',11:'Charge',12:'Rotate',98:'Rotate',99:'Rotate'}
ATTACHMENTS={0:'head',-1:'ground'}
PLACES={'cast':'unk0','attack':'unk2','hit':'unk4','projectile':'unk6'}

def integers(line):
    return [int(n) for n in re.findall(r'-?\d+',line)]

def field(row, name):
    return re.search(r'\.'+name+r' = (-?\w+)',row)[1]

def effect_table(text):
    rows=re.findall(r'^    \[(\d+)\] = \{(\.animType[^}]*)\}',text,re.M)
    if len(rows)!=EFFECT_COUNT: raise ValueError(f'Expected {EFFECT_COUNT} effects, found {len(rows)}')
    names=dict(kind='animType',file='effectId',palette='unk8',sequence='animId',attach='unk1c',loop='loop')
    return {int(number):{key:int(field(row,name)) for key,name in names.items()} for number,row in rows}

def move_table(text):
    rows=re.findall(r'^    \[(MOVE_\w+)\] = \{(\.unk0[^}]*)\}',text,re.M)
    if not rows: raise ValueError('No move table found')
    return {name:dict({key:int(field(row,source)) for key,source in PLACES.items()},arc=field(row,'useSineWobble')=='TRUE',body=int(field(row,'unk10'))) for name,row in rows}

def move_ids(text):
    return {name:int(value,16) for name,value in re.findall(r'#define (MOVE_\w+) (0x[0-9a-fA-F]+)',text)}

def palette_colors(text):
    return [tuple(integers(line)) for line in text.splitlines()[3:] if line.strip()]

def arrays(text, kind):
    return {name:body.strip().splitlines() for name,body in re.findall(r'const '+kind+r' (\w+)\[\] = \{(.*?)\n\};',text,re.S)}

def pointers(text):
    found=re.findall(r'const ax_\w+ \*const(?: \*const)? (\w+)\[\] = \{(.*?)\n\};',text,re.S)
    return {name:re.findall(r'\b(NULL|g\w+)',body) for name,body in found}

def parse_effect(text):
    poses={name:[integers(line) for line in lines] for name,lines in arrays(text,'ax_pose').items()}
    animations={name:[integers(line) for line in lines] for name,lines in arrays(text,'ax_anim').items()}
    tables=pointers(text)
    pose_table=next(table for table in tables.values() if table[0] in poses)
    sequence_table=[table for table in tables.values() if table[0] in tables][-1]
    sequences=[[frame for frame in animations[tables[name][0]] if frame[0]>0] for name in sequence_table]
    return [poses[name] for name in pose_table],sequences

def draw_pose(pose, sheet, palette, offset, canvas):
    tiles=sheet.load();pixels=canvas.load();rows=sheet.height//8
    for piece in reversed(pose):
        _,first,second,y_shape,x_size,tile=piece
        if (first,second)==(255,-1): continue
        colors=palette(tile>>12 if x_size&KEEPS_PALETTE else None)
        wide,high=SIZES[y_shape>>14][x_size>>14]
        left=(x_size&0x1ff)-256+offset[0]+CANVAS//2;top=(y_shape&0x3ff)-512+offset[1]+CANVAS//2
        for y in range(high*8):
            for x in range(wide*8):
                column=wide*8-1-x if x_size&0x1000 else x
                line=high*8-1-y if x_size&0x2000 else y
                index=(tile&0x3ff)+line//8*wide+column//8
                if index>=rows: continue
                value=tiles[column%8,index*8+line%8]&15
                if value and 0<=left+x<CANVAS and 0<=top+y<CANVAS: pixels[left+x,top+y]=colors[value]+(255,)

class Effects:
    def __init__(self, table, load, shared):
        self.table=table;self.load=load;self.shared=shared;self.parsed={};self.rendered={};self.colors={}
    def file(self, number):
        if number not in self.parsed:
            text,palette,sheet=self.load(number)
            self.parsed[number]=(*parse_effect(text),palette_colors(palette),sheet)
        return self.parsed[number]
    def shared_colors(self, number):
        if number not in self.colors: self.colors[number]=palette_colors(self.shared(number))
        return self.colors[number]
    def render(self, number):
        if number not in self.rendered: self.rendered[number]=self.draw(number)
        return self.rendered[number]
    def draw(self, number):
        entry=self.table[number]
        if number==0 or entry['kind']==BACKGROUND: return None
        poses,sequences,own,sheet=self.file(entry['file'])
        def palette(piece):
            chosen=entry['palette'] if piece is None else piece
            return own if chosen==OWN_PALETTE else self.shared_colors(chosen)
        first=entry['sequence'];count=8 if len(sequences)%8==0 else 1
        rows=[]
        for sequence in sequences[first:first+count]:
            frames=[]
            for frame in sequence:
                canvas=Image.new('RGBA',(CANVAS,CANVAS))
                draw_pose(poses[frame[2]],sheet,palette,frame[3:5],canvas)
                frames.append(canvas)
            rows.append(frames)
        boxes=[box for frames in rows for box in (frame.getbbox() for frame in frames) if box]
        if not boxes: return None
        left,top=min(b[0] for b in boxes),min(b[1] for b in boxes)
        right,bottom=max(b[2] for b in boxes),max(b[3] for b in boxes)
        w,h=right-left,bottom-top
        strip=Image.new('RGBA',(w*max(map(len,rows)),h*len(rows)))
        for y,frames in enumerate(rows):
            for x,frame in enumerate(frames): strip.paste(frame.crop((left,top,right,bottom)),(x*w,y*h))
        durations=[[frame[0] for frame in sequence] for sequence in sequences[first:first+count]]
        return strip,dict(w=w,h=h,rows=len(rows),durations=durations,origin=[CANVAS//2-left,CANVAS//2-top],attach=ATTACHMENTS.get(entry['attach'],'body'),loop=bool(entry['loop']))

def identifier(move):
    return move.removeprefix('MOVE_')

def moves_from(table, ids, data, learnable, effects):
    moves={}
    for name,row in table.items():
        if name not in learnable: continue
        source=data[ids[name]]
        shown={place:str(row[place]) for place in PLACES if row[place] and effects.render(row[place])}
        moves[identifier(name)]=dict(name=identifier(name).replace('_',' ').title(),type=source['type'].removeprefix('TYPE_').lower(),power=source['basePower'],body=BODIES.get(row['body'],'Attack'),**shown,arc=row['arc'])
    return moves

def learnsets(monsters, learned):
    dex={m['name'].removeprefix('MonsterName'):m['dexInternal'][0] for m in monsters}
    return {f"{dex[entry['pokemon']]:04d}":list(dict.fromkeys(identifier(m['move']) for m in entry['levelUpMoves'])) for entry in learned if entry['pokemon'] in dex}

def by_type(moves):
    attacks=[(name,move) for name,move in moves.items() if move['power']>=3 and any(place in move for place in ('attack','hit','projectile'))]
    result={}
    for name,move in sorted(attacks,key=lambda item:item[1]['power']): result.setdefault(move['type'],[]).append(name)
    return result

def export(out, cache):
    out=Path(out);out.mkdir(parents=True,exist_ok=True);sources={}
    def get(path):
        raw=fetch(cache,REPO+path)
        sources[path]=dict(url=REPO+path,file=path.rsplit('/',1)[1],sha256=hashlib.sha256(raw).hexdigest())
        return raw
    def text(path): return get(path).decode('utf-8')
    tables=text('src/effect_data.c');table=effect_table(tables);moves=move_table(tables)
    learned=json.loads(text('data/monster/learnset/learnset_data.json'));learned=learned if isinstance(learned,list) else next(iter(learned.values()))
    monsters=json.loads(text('data/monster/monster_data.json'));data=json.loads(text('data/move/move_data.json'));ids=move_ids(text('include/constants/move_id.h'))
    learnable={m['move'] for entry in learned for m in entry['levelUpMoves']}|{m for entry in learned for m in entry['HMTMMoves']}
    used={moves[name][place] for name in learnable for place in PLACES}
    files={table[number]['file'] for number in used if number and table[number]['kind']!=BACKGROUND}
    paths=lambda n:(f'src/data/effects/efob{n:03d}.c',f'data/effects/efob{n:03d}.pal',f'data/effects/efob{n:03d}.png')
    with ThreadPoolExecutor(8) as pool: list(pool.map(get,[path for n in files for path in paths(n)]))
    def load(n):
        code,palette,image=paths(n)
        return text(code),text(palette),Image.open(io.BytesIO(get(image)))
    effects=Effects(table,load,lambda n:text(f'graphics/ax/pal/{n}.pal'))
    result=dict(version=1,revision=REV,credit=CREDIT,effects={},moves=moves_from(moves,ids,data,learnable,effects),learnsets=learnsets(monsters,learned))
    result['byType']=by_type(result['moves'])
    written=['moves.json']
    for number in sorted(n for n in used if n and effects.render(n)):
        strip,meta=effects.render(number);strip.save(out/f'{number}.png',optimize=True)
        result['effects'][str(number)]=dict(file=f'moves/{number}.png',**meta);written.append(f'{number}.png')
    (out/'moves.json').write_text(json.dumps(result)+'\n',encoding='utf-8')
    return dict(sources=[sources[path] for path in sorted(sources)],files=written)
