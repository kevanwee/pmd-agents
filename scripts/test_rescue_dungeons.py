import json, struct, unittest
from PIL import Image
from rescue_dungeons import Archive, at4p, atlas, ROOT, color_loops, indexed, levitating, movement_types, picture, residents

def stream(control, body):
    data=bytes([control])+body
    return b'AT4P'+bytes([0])+struct.pack('<H',18+len(data))+bytes(range(9))+b'\0\0'+data

def tiles(*values):
    return b''.join(bytes([value*17])*32 for value in values)

def chunks(*entries):
    return [entry for chunk in entries for entry in [chunk]*9]+[0]*9*(250-len(entries))

def lookup(chosen):
    table=bytearray(784*3)
    for index,chunk in chosen.items(): table[index]=chunk
    return bytes(table)

PALETTE=b''.join(bytes([n,n,n,0]) for n in range(192))
STILL=[(0,0,[])]*32

class DungeonTests(unittest.TestCase):
    def test_at4p_decodes_literals_copies_and_repeated_nibbles(self):
        self.assertEqual(at4p(stream(0b10000000,b'\x41\x9f\xff\x05')),b'A'*13+b'\x55\x55')
    def test_archive_follows_wrappers_and_joins_split_labels(self):
        text='\n'.join(['StartOfDungeonTable:','.4byte name','.4byte wrapped','name:','.string "b14pal\\0"','wrapped:','.string "SIRO"','.4byte real','real:','.byte 1, 0x02','.byte 3 @ note'])
        self.assertEqual(Archive(text).blob('b14pal')[:3],b'\x01\x02\x03')
    def test_lookup_keeps_variant_order_and_numbers_live_chunks_last(self):
        cel=chunks(0|3<<12,1|10<<12,1|3<<12);loops=list(STILL);loops[1]=(2,6,[(9,9,9),(200,0,0)])
        image,meta=atlas(tiles(1,1),cel,lookup({0:2,1:1,2:0}),PALETTE,loops)
        self.assertEqual((meta['still'],meta['live'],meta['frames'],meta['frameMs']),(2,1,2,100))
        self.assertEqual(meta['lookup'][:4],[1,2,0,0]);self.assertEqual(len(meta['lookup']),2304)
        self.assertEqual([image.getpixel((cell*24,0)) for cell in range(4)],[(49,49,49),(49,49,49),(9,9,9),(200,0,0)])
    def test_picture_reads_nine_tiles_of_the_numbered_picture(self):
        blank=['0']*(32*9*19+4);third=['0x21']*32
        text='\n'.join(['trappat:','.byte '+','.join(blank+['0']*64+third+['0']*(32*6)),'gUnknown_84F4520:','.byte 0,0,0,0,10,11,12,0,20,21,22,0'])
        image=picture(text,19)
        self.assertEqual([image.size,image.getpixel((16,0)),image.getpixel((17,7)),image.getpixel((0,0))],[(24,24),(10,11,12,255),(20,21,22,255),(0,0,0,0)])
    def test_loops_of_different_speeds_share_the_shortest_step(self):
        loops=list(STILL);loops[0]=(4,6,[(n,0,0) for n in range(4)]);loops[1]=(2,12,[(0,n,0) for n in range(2)])
        self.assertEqual(color_loops(loops),(6,4))
    def test_frames_are_limited(self):
        loops=list(STILL);loops[0]=(16,3,[(n,0,0) for n in range(16)]);loops[1]=(16,60,[(0,n,0) for n in range(16)])
        self.assertEqual(color_loops(loops),(3,32))
    def test_indexing_keeps_every_color_exact(self):
        few=Image.new('RGB',(16,16));few.putdata([(n,255-n,n//2) for n in range(256)])
        self.assertEqual((indexed(few).mode,list(indexed(few).convert('RGB').getdata())),('P',list(few.getdata())))
        many=Image.new('RGB',(17,17));many.putdata([(n%256,n//256,0) for n in range(289)])
        self.assertIs(indexed(many),many)
    def test_movement_types_use_the_national_dex_and_the_first_record(self):
        monsters=[dict(name='MonsterNamePidgey',dexInternal=[16,16]),dict(name='MonsterNameSquirtle',dexInternal=[7,7],movementType='MOVEMENT_TYPE_WATER'),dict(name='MonsterNameCharizard',dexInternal=[6,6],movementType='MOVEMENT_TYPE_LAVA'),
                  dict(name='MonsterNameButterfree',dexInternal=[12,12],movementType='MOVEMENT_TYPE_CHASM'),dict(name='MonsterNameGengar',dexInternal=[94,94],movementType='MOVEMENT_TYPE_WALL'),dict(name='MonsterNameGengar2',dexInternal=[94,95]),dict(name='MonsterNameDecoy',dexInternal=[0,420])]
        self.assertEqual(movement_types(monsters),{'0016':'walk','0007':'swim','0006':'lava','0012':'float','0094':'float'})
    def test_residents_come_from_the_games_own_lists_then_by_type(self):
        def table(**chances): return dict(pokemon=[dict(species='MONSTER_'+name,probability=chance) for name,chance in chances.items()])
        species='id,identifier,is_legendary,is_mythical\n1,nidoran-f,0,0\n2,zubat,0,0\n3,zapdos,1,0\n4,shinx,0,0\n5,gible,0,0\n6,manaphy,0,1\n7,rotom,0,0\n10001,rotom-heat,0,0\n'
        types='pokemon_id,type_id,slot\n1,4,1\n2,4,1\n3,13,1\n4,13,1\n5,16,1\n5,5,2\n6,11,1\n7,13,1\n7,8,2\n10001,13,1\n'
        names='id,identifier\n4,poison\n5,ground\n8,ghost\n11,water\n13,electric\n16,dragon\n'
        config=[dict(id='cave',types=dict(electric=4,ghost=4)),dict(id='canyon',types=dict(ground=5,dragon=1)),dict(id='woods',types=dict(ghost=4,electric=4))]
        found=dict(cave=[table(NIDORAN_F=5,ZAPDOS=5,ZUBAT=0)],canyon=[table(ZUBAT=5),table(NIDORAN_F=1)],woods=[])
        self.assertEqual(residents(config,found,species,types,names),dict(cave=[1,4,7],canyon=[1,2,5],woods=[4,7]))
    def test_every_configured_dungeon_names_regions_and_types(self):
        for dungeon in json.loads((ROOT/'assets/dungeons.json').read_text(encoding='utf-8')):
            self.assertTrue(dungeon['regions'] and dungeon['types'])
    def test_levitating_reads_species_only(self):
        self.assertEqual(levitating('pokemon_id,ability_id,is_hidden,slot\n92,26,0,1\n93,27,0,1\n487,26,0,1\n10007,26,0,1\n'),[92,487])

if __name__=='__main__': unittest.main()
