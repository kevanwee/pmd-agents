import unittest
from PIL import Image
from rescue_moves import EFFECT_COUNT, Effects, effect_table, learnsets, move_ids, moves_from, topped_up

POSE='const ax_pose %s[] = {\n    { -1, { 0, 0 }, %d, %d, %d },\n    { -1, { 255, -1 }, 65535, 65535, 65535 },\n};\n'
ANIM='const ax_anim %s[] = {\n    { %d,   0,   %d, { %d, %d }, { 0, 0 } },\n    { 0,   0,   0, { 0, 0 }, { 0, 0 } },\n};\n'

def source(sequences=1, pose=(512, 256, 0)):
    text=POSE%(('gPose',)+pose)
    text+='const ax_pose *const gPoses[] = {\n    gPose,\n};\n'
    for n in range(sequences):
        text+=ANIM%(f'gAnim{n}', 3+n, 0, 0, 0)
        text+='const ax_anim *const gList%d[] = {\n    gAnim%d,\n};\n'%(n,n)
    text+='const ax_anim *const *const gTable[] = {\n'+''.join(f'    gList{n},\n' for n in range(sequences))+'};\n'
    return text

def palette(color):
    return 'JASC-PAL\n0100\n16\n'+'0 0 0\n'+('%d %d %d\n'%color)*15

def sheet(cells):
    image=Image.new('P',(8,8*len(cells)))
    for index,pixels in enumerate(cells):
        for (x,y),value in pixels.items(): image.putpixel((x,index*8+y),value)
    return image

RED,GREEN=(255,0,0),(0,255,0)

def effects(text, cells, table):
    return Effects(table, lambda file: (text, palette(GREEN), sheet(cells)), lambda number: palette(RED))

def entry(kind=3, file=5, pal=14, sequence=0, attach=0, loop=0):
    return dict(kind=kind,file=file,palette=pal,sequence=sequence,attach=attach,loop=loop)

class MoveEffectTests(unittest.TestCase):
    def test_pose_uses_tile_order_and_flips(self):
        tall_flipped=(512|2<<14, 256|0x1000, 0)
        result=effects(source(pose=tall_flipped),[{(0,0):1},{(1,2):1}],{1:entry()}).render(1)
        image,meta=result
        self.assertEqual((meta['w'],meta['h']),(2,11))
        lit={(x,y) for x in range(image.width) for y in range(image.height) if image.getpixel((x,y))[3]}
        self.assertEqual(lit,{(1,0),(0,10)})
        self.assertEqual(meta['origin'],[-6,0])
    def test_palette_14_is_own_and_others_are_shared(self):
        table={1:entry(pal=14),2:entry(pal=3)}
        both=effects(source(),[{(0,0):1}],table)
        self.assertEqual(both.render(1)[0].getpixel((0,0)),GREEN+(255,))
        self.assertEqual(both.render(2)[0].getpixel((0,0)),RED+(255,))
    def test_flagged_piece_keeps_its_own_palette(self):
        asked=[]
        flagged=Effects({1:entry(pal=14)},lambda file:(source(pose=(512,256|0x400,3<<12)),palette(GREEN),sheet([{(0,0):1}])),lambda number:asked.append(number) or palette(RED))
        self.assertEqual(flagged.render(1)[0].getpixel((0,0)),RED+(255,));self.assertEqual(asked,[3])
    def test_effects_are_cut_to_a_window_around_the_attachment(self):
        far=effects(source(pose=(512-200,256,0)),[{(0,0):1}],{1:entry()})
        self.assertIsNone(far.render(1))
    def test_directional_effect_has_eight_rows(self):
        eight=effects(source(8),[{(0,0):1}],{1:entry()}).render(1)[1]
        self.assertEqual((eight['rows'],eight['durations']),(8,[[3+n] for n in range(8)]))
        three=effects(source(3),[{(0,0):1}],{1:entry(sequence=2)}).render(1)[1]
        self.assertEqual((three['rows'],three['durations']),(1,[[5]]))
    def test_background_and_blank_effects_are_left_out(self):
        table={0:entry(),1:entry(kind=4),2:entry()}
        blank=effects(source(),[{}],table)
        self.assertIsNone(blank.render(0));self.assertIsNone(blank.render(1));self.assertIsNone(blank.render(2))
        row=dict(cast=0,attack=0,hit=1,projectile=2,arc=False,body=3)
        moves=moves_from({'MOVE_EMBER':row},{'MOVE_EMBER':0},[dict(name='MoveNameEmber',basePower=7,type='TYPE_FIRE')],{'MOVE_EMBER'},blank)
        self.assertEqual(moves['EMBER'],dict(name='Ember',type='fire',power=7,body='Shoot',arc=False))
    def test_moves_match_by_id_not_name(self):
        ids=move_ids('#define MOVE_NOTHING 0x0\n#define MOVE_BITE 0x1\n')
        row=dict(cast=0,attack=0,hit=0,projectile=0,arc=True,body=2)
        data=[dict(name='MoveNameNone',basePower=0,type='TYPE_NORMAL'),dict(name='MonsterCategoryBite',basePower=7,type='TYPE_DARK')]
        self.assertEqual(moves_from({'MOVE_BITE':row},ids,data,{'MOVE_BITE'},None)['BITE'],dict(name='Bite',type='dark',power=7,body='Strike',arc=True))
    def test_learnsets_use_the_national_dex_and_drop_repeats(self):
        monsters=[dict(name='MonsterNameHoOh',dexInternal=[250,277])]
        learned=[dict(pokemon='HoOh',levelUpMoves=[dict(move='MOVE_GUST',level=1),dict(move='MOVE_GUST',level=9),dict(move='MOVE_WISH',level=9)],HMTMMoves=['MOVE_CUT'])]
        self.assertEqual(learnsets(monsters,learned),{'0250':['GUST','WISH']})
    def test_a_short_move_list_is_topped_up_from_the_main_games(self):
        attack=lambda kind:dict(type=kind,power=7)
        moves={**{f'HIT_{n}':attack('normal') for n in range(8)},'GROWL':dict(type='normal',power=2),'SOLARBEAM':attack('grass'),'SURF':attack('water'),'FAINT_ATTACK':attack('dark')}
        names={**{n+1:f'hit-{n}' for n in range(8)},20:'growl',21:'solar-beam',22:'surf',23:'feint-attack',24:'apple-acid'}
        level,machine=1,4
        known=[(842,1,level),(842,20,level),(842,23,level),(842,24,level),(842,22,machine),(842,21,machine),(25,1,level),(25,2,level),*[(9,n+1,level) for n in range(8)]]
        recorded={'0025':['HIT_5'],'0009':[f'HIT_{n}' for n in range(8)]}
        self.assertEqual(topped_up(recorded,moves,names,known,{842:{'grass','dragon'}}),{'0009':recorded['0009'],'0025':['HIT_5','HIT_0','HIT_1'],'0842':['HIT_0','FAINT_ATTACK','SOLARBEAM','SURF']})
    def test_a_full_move_list_takes_no_machines(self):
        moves={f'HIT_{n}':dict(type='normal',power=7) for n in range(9)}
        known=[(900,n,1) for n in range(8)]+[(900,8,4)]
        self.assertEqual(len(topped_up({},moves,{n:f'hit-{n}' for n in range(9)},known,{})['0900']),8)
    def test_unparsed_table_is_an_error(self):
        with self.assertRaises(ValueError): effect_table('static const x y[448] = {\n};')
        self.assertEqual(EFFECT_COUNT,448)

if __name__=='__main__': unittest.main()
