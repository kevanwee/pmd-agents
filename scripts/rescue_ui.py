import hashlib, json, struct
from pathlib import Path
from PIL import Image
from rescue_dungeons import Archive
from rescue_maps import REPO, REV, fetch

CREDIT='Pokemon Mystery Dungeon: Red Rescue Team; original menu window frames, cursors, icons and font, decoded from pinned pret/pmd-red. Local reference only.'
SOURCE='data/system_sbin.s'
CELL,ROWS,ROW_BYTES,RECORD=8,12,6,12
FIRST_TILE=0x278
FILL=1
CLEAR=(0,0,0,0)
PALETTES=dict(blue=0,red=2,yellow=3,pink=4,green=6)
WINDOW=(0x2D8,0x2D9,0x2DA)
THIN=(0x2DC,0x2DD,0x2DE)
THIN_EDGE=4
ARROWS=dict(cursor=[4],spent=[5],left=[2],right=[3],down=[0,1])
BRACKETS=(8,9,10,11)
FIRST_WIDE,LAST_WIDE,RAW_COLOURS=0x8140,0x81FF,1
BASELINE=9
ICONS=dict(star=0x8742,mail=0x8487,orb=0x874F)
PIXEL=128
NOT_LETTERS={0x81,0x8D,0x8F,0x90,0x9D,0x96,0x97,0xAD,0xB7,0xB8,0xBC,0x7F}
RENAMED={0x85:'…',0xBA:'⁰',0xBD:'♂',0xBE:'♀',0x8145:'·',0x815B:'—',0x817C:'–',0x819B:'○',0x81A8:'→',0x81A9:'←',0x81AA:'↑',0x81AB:'↓',0x81F4:'♪',0x8187:'∞'}

def nibbles(raw):
    return [part for byte in raw for part in (byte&15,byte>>4)]

def tile(raw, number, palette):
    image=Image.new('RGBA',(CELL,CELL))
    image.putdata([(*palette[value],255) if value else CLEAR for value in nibbles(raw[number*32:number*32+32])])
    return image

def frame(corner, edge, side, palette):
    corner,edge,side=(tile(raw,0,palette) for raw in (corner,edge,side))
    image=Image.new('RGBA',(CELL*3,CELL*3));far=CELL*2
    image.paste(corner,(0,0));image.paste(edge,(CELL,0));image.paste(side,(0,CELL))
    left=image.crop((0,0,CELL,far));image.paste(left.transpose(Image.Transpose.FLIP_LEFT_RIGHT),(far,0))
    top=image.crop((0,0,CELL*3,CELL));image.paste(top.transpose(Image.Transpose.FLIP_TOP_BOTTOM),(0,far))
    outside={(x,y) for x in range(CELL*3) for y in range(CELL*3) if (x in (0,CELL*3-1) or y in (0,CELL*3-1)) and not image.getpixel((x,y))[3]};queue=list(outside)
    while queue:
        x,y=queue.pop()
        for near in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if near not in outside and all(0<=part<CELL*3 for part in near) and not image.getpixel(near)[3]: outside.add(near);queue.append(near)
    for y in range(CELL*3):
        for x in range(CELL*3):
            if not image.getpixel((x,y))[3] and (x,y) not in outside: image.putpixel((x,y),(*palette[FILL],255))
    return image

def thinned(image):
    return image.crop((THIN_EDGE,THIN_EDGE,image.width-THIN_EDGE,image.height-THIN_EDGE))

def glyphs(archive, coloured=False):
    head=archive.label_of('kanji_a');records=archive.pointers[head][-1];data=archive.data[records];found={}
    for number in range(struct.unpack('<I',archive.data[head][:4])[0]):
        code,width,_,_,style=struct.unpack('<HhBBB',data[number*RECORD+4:number*RECORD+11])
        if coloured!=bool(style&RAW_COLOURS or code>LAST_WIDE): continue
        raw=archive.data[archive.pointers[records][number]]
        found[code]=([nibbles(raw[y*ROW_BYTES:(y+1)*ROW_BYTES]) for y in range(ROWS)],width)
    return found

def character(code):
    if code in NOT_LETTERS: return []
    if code in RENAMED: return [RENAMED[code]]
    return list(bytes([code]).decode('cp1252')) if code<256 else []

def repeated(shape, times):
    rows,width=shape
    return [(row[:width]*times+[0]*len(row))[:max(len(row),width*times)] for row in rows],width*times

def outline(rows):
    filled=lambda x,y:0<=y<len(rows) and 0<=x<len(rows[y]) and bool(rows[y][x])
    edges={}
    for y,row in enumerate(rows):
        for x in range(len(row)):
            if not filled(x,y): continue
            for start,end,near in (((x,y),(x+1,y),(x,y-1)),((x+1,y),(x+1,y+1),(x+1,y)),((x+1,y+1),(x,y+1),(x,y+1)),((x,y+1),(x,y),(x-1,y))):
                if not filled(*near): edges.setdefault(start,[]).append(end)
    loops=[]
    while edges:
        start=at=next(iter(edges));loop=[];heading=None
        while True:
            ways=edges[at];right=heading and (at[0]-heading[1],at[1]+heading[0])
            to=right if right in ways else ways[0];ways.remove(to)
            if not ways: del edges[at]
            turned=(to[0]-at[0],to[1]-at[1])
            if turned!=heading: loop.append(at)
            heading=turned;at=to
            if at==start: break
        loops.append(loop)
    return loops

def drawing(rows, baseline):
    loops=outline(rows)
    if not loops: return b'',(0,0,0,0)
    points=[(x*PIXEL,(baseline-y)*PIXEL) for loop in loops for x,y in loop];ends=[];count=0
    for loop in loops: count+=len(loop);ends.append(count-1)
    box=(min(x for x,_ in points),min(y for _,y in points),max(x for x,_ in points),max(y for _,y in points))
    steps=lambda axis:b''.join(struct.pack('>h',here[axis]-before[axis]) for before,here in zip([(0,0)]+points,points))
    body=struct.pack('>hhhhh',len(loops),*box)+struct.pack(f'>{len(ends)}H',*ends)+b'\0\0'+b'\1'*count+steps(0)+steps(1)
    return body+bytes(-len(body)%4),box

def checksum(data):
    padded=data+bytes(-len(data)%4)
    return sum(struct.unpack(f'>{len(padded)//4}I',padded))&0xffffffff

def letter_map(letters):
    codes=[ord(letter) for letter in letters];segments=len(codes)+1;reach=1
    while reach*2<=segments: reach*=2
    table=struct.pack('>HHHHHHH',4,16+segments*8,0,segments*2,reach*2,reach.bit_length()-1,(segments-reach)*2)
    table+=struct.pack(f'>{segments}H',*codes,0xffff)+b'\0\0'+struct.pack(f'>{segments}H',*codes,0xffff)
    table+=struct.pack(f'>{segments}H',*[(number+1-code)&0xffff for number,code in enumerate(codes)],1)+bytes(segments*2)
    return struct.pack('>HHHHI',0,1,3,1,12)+table

def names(family):
    entries=[(1,family),(2,'Regular'),(3,family+' '+REV[:7]),(4,family),(6,family.replace(' ',''))];text=b'';records=b''
    for number,value in entries:
        raw=value.encode('utf-16-be');records+=struct.pack('>HHHHHH',3,1,0x409,number,len(raw),len(text));text+=raw
    return struct.pack('>HHH',0,len(entries),6+len(records))+records+text

def truetype(shapes, baseline):
    em=ROWS*PIXEL;letters=sorted(shapes);missing=([[0]*ROWS for _ in range(ROWS)],CELL)
    outlines=[drawing(rows,baseline) for rows,_ in [missing]+[shapes[letter] for letter in letters]]
    widths=[width*PIXEL for _,width in [missing]+[shapes[letter] for letter in letters]]
    boxes=[box for body,box in outlines if body];bounds=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes))
    starts=[0]
    for body,_ in outlines: starts.append(starts[-1]+len(body))
    points=[struct.unpack('>h',body[:2])[0] for body,_ in outlines if body];counts=[struct.unpack('>H',body[8+loops*2:10+loops*2])[0]+1 for (body,_),loops in zip([o for o in outlines if o[0]],points)]
    up,down=baseline*PIXEL,(ROWS-baseline)*PIXEL
    tables={
        'OS/2':struct.pack('>HhHHHhhhhhhhhhhh10sIIII4sHHHhhhHHIIhhHHH',4,sum(widths)//len(widths),400,5,0,em//2,em//2,0,em//8,em//2,em//2,0,em//3,PIXEL,em//4,0,bytes(10),1,0,0,0,b'PRET',0x40,ord(letters[0]),min(0xffff,ord(letters[-1])),up,-down,0,up,down,1,0,5*PIXEL,7*PIXEL,0,32,1),
        'cmap':letter_map(letters),
        'glyf':b''.join(body for body,_ in outlines),
        'head':struct.pack('>IIIIHHqqhhhhHHhhh',0x10000,0x10000,0,0x5F0F3CF5,0b1011,em,0,0,*bounds,0,ROWS,2,1,0),
        'hhea':struct.pack('>IhhhHhhhhhhhhhhhH',0x10000,up,-down,0,max(widths),0,0,bounds[2],1,0,0,0,0,0,0,0,len(widths)),
        'hmtx':b''.join(struct.pack('>Hh',width,box[0]) for width,(_,box) in zip(widths,outlines)),
        'loca':struct.pack(f'>{len(starts)}I',*starts),
        'maxp':struct.pack('>IHHHHHHHHHHHHHH',0x10000,len(outlines),max(counts),max(points),0,0,2,0,0,0,0,0,0,0,0),
        'name':names('Rescue Team Menu'),
        'post':struct.pack('>IIhhIIIII',0x30000,0,-PIXEL,PIXEL,0,0,0,0,0),
    }
    reach=1
    while reach*2<=len(tables): reach*=2
    head=struct.pack('>IHHHH',0x10000,len(tables),reach*16,reach.bit_length()-1,(len(tables)-reach)*16);at=len(head)+16*len(tables);body=b''
    for name,data in tables.items():
        head+=name.encode()+struct.pack('>III',checksum(data),at+len(body),len(data));body+=data+bytes(-len(data)%4)
    font=bytearray(head+body);place=struct.unpack('>I',head[12+16*list(tables).index('head')+8:][:4])[0]
    struct.pack_into('>I',font,place+8,(0xB1B0AFBA-checksum(bytes(font)))&0xffffffff)
    return bytes(font)

def trimmed(image):
    return image.crop(image.getbbox())

def strip(raw, numbers, palette):
    image=Image.new('RGBA',(CELL*len(numbers),CELL))
    for place,number in enumerate(numbers): image.paste(tile(raw,number,palette),(place*CELL,0))
    return image

def brackets(raw, palette):
    image=Image.new('RGBA',(CELL*2,CELL*2))
    for place,number in enumerate(BRACKETS): image.paste(tile(raw,number,palette),(place%2*CELL,place//2*CELL))
    return image

def icon(rows, palette):
    image=Image.new('RGBA',(ROWS,ROWS));image.putdata([(*palette[value],255) if value else CLEAR for row in rows for value in row])
    return trimmed(image)

def colours(raw, palette=0):
    return [tuple(raw[(palette*16+n)*4:(palette*16+n)*4+3]) for n in range(16)]

def export(out, cache):
    out=Path(out);out.mkdir(parents=True,exist_ok=True)
    raw=fetch(Path(cache)/Path(SOURCE).parent,REPO+SOURCE);archive=Archive(raw.decode('utf-8'),'DataRootTable')
    tiles,sprites=archive.blob('font')[4:],archive.blob('fontsp')[4:];palettes,pointers=archive.blob('fontpal'),colours(archive.blob('fontsppa'))
    part=lambda number:tiles[(number-FIRST_TILE)*32:(number-FIRST_TILE+1)*32]
    pictures={}
    for colour,number in PALETTES.items():
        palette=colours(palettes,number)
        pictures['window-'+colour]=frame(*map(part,WINDOW),palette);pictures['choice-'+colour]=thinned(frame(*map(part,THIN),palette))
    pictures.update({name:trimmed(strip(sprites,numbers,pointers)) for name,numbers in ARROWS.items()},brackets=brackets(sprites,pointers))
    drawn=glyphs(archive,True);pictures.update({name:icon(drawn[code][0],colours(palettes)) for name,code in ICONS.items()})
    for name,picture in pictures.items(): picture.save(out/f'{name}.png',optimize=True)
    shapes={letter:shape for code,shape in glyphs(archive).items() for letter in character(code)}
    shapes['…']=repeated(shapes['.'],3)
    (out/'menu.ttf').write_bytes(truetype(shapes,BASELINE))
    result=dict(version=1,revision=REV,credit=CREDIT,font='ui/menu.ttf',pictures={name:dict(file=f'ui/{name}.png',width=picture.width,height=picture.height) for name,picture in pictures.items()})
    (out/'ui.json').write_text(json.dumps(result,separators=(',',':'))+'\n',encoding='utf-8',newline='\n')
    return dict(sources=[dict(url=REPO+SOURCE,file=SOURCE,sha256=hashlib.sha256(raw).hexdigest())],files=['ui.json','menu.ttf',*(f'{name}.png' for name in pictures)])
