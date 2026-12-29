import io, struct, unittest
from PIL import Image, ImageFont
from rescue_dungeons import Archive
from rescue_ui import FILL, PALETTES, ROWS, character, repeated, frame, glyphs, outline, tile, truetype

def packed(rows):
    return b''.join(bytes(row[n]|row[n+1]<<4 for n in range(0,len(row),2)) for row in rows)

def drawn(cells):
    return [[1 if (x,y) in cells else 0 for x in range(12)] for y in range(ROWS)]

PALETTE=[(n,n,n) for n in range(16)]
CORNER=packed([[0]*8]+[[0]+[13]*7]+[[0,13]+[0]*6]*6)
EDGE=packed([[0]*8,[13]*8]+[[0]*8]*6)
SIDE=packed([[0,13]+[0]*6]*8)

class UiTests(unittest.TestCase):
    def test_tiles_read_the_low_nibble_first_and_keep_colour_zero_clear(self):
        picture=tile(bytes([0x21])+bytes(31),0,PALETTE)
        self.assertEqual([picture.getpixel((x,0)) for x in range(3)],[(1,1,1,255),(2,2,2,255),(0,0,0,0)])
    def test_a_frame_mirrors_its_corner_fills_the_inside_and_leaves_the_outside_clear(self):
        picture=frame(CORNER,EDGE,SIDE,PALETTE)
        self.assertEqual(picture.size,(24,24))
        for x,y in ((0,0),(23,0),(0,23),(23,23),(12,0),(0,12)): self.assertEqual(picture.getpixel((x,y))[3],0,(x,y))
        for x,y in ((1,1),(22,1),(1,22),(22,22),(12,1),(1,12),(22,12),(12,22)): self.assertEqual(picture.getpixel((x,y)),(13,13,13,255),(x,y))
        for x,y in ((2,2),(12,12),(21,21)): self.assertEqual(picture.getpixel((x,y)),(*PALETTE[FILL],255),(x,y))
    def test_character_codes_follow_the_games_own_character_map(self):
        self.assertEqual([character(code) for code in (0x41,0xE9,0x92,0x85,0xBD,0xBE,0x81A9,0x81A8)],[list('A'),list('é'),list('’'),list('…'),list('♂'),list('♀'),list('←'),list('→')])
        self.assertEqual([character(code) for code in (0x96,0x97,0x9D,0xB7,0xBC,0x82A0,0x8740)],[[]]*7,'superscripts, blanks, duplicates, inverted kana and coloured icons are left out')
    def test_outlines_are_closed_loops_and_holes_run_the_other_way(self):
        area=lambda loop:sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(loop,loop[1:]+loop[:1]))/2
        self.assertEqual([len(loop) for loop in outline(drawn({(0,0),(1,0),(0,1),(1,1)}))],[4])
        ring=outline(drawn({(x,y) for x in range(3) for y in range(3)}-{(1,1)}))
        self.assertEqual(sorted(area(loop) for loop in ring),[-1,9])
        self.assertEqual(len(outline(drawn({(0,0),(1,1)}))),2,'pixels that touch at a corner stay apart')
    def test_the_font_draws_every_pixel_it_was_given(self):
        shapes={'A':(drawn({(1,2),(0,3),(2,3),(0,8),(2,8)}),4),'é':(drawn({(2,0),(0,5),(1,5),(1,7)}),5),' ':(drawn(set()),4),'g':(drawn({(0,4),(1,10),(1,11)}),3)}
        font=ImageFont.truetype(io.BytesIO(truetype(shapes,9)),ROWS)
        self.assertEqual(font.getmetrics(),(9,3))
        for letter,(rows,width) in shapes.items():
            self.assertEqual(font.getlength(letter),width)
            mask,(left,top)=font.getmask2(letter,mode='L');found={(x+left,y+top) for y in range(mask.size[1]) for x in range(mask.size[0]) if mask.getpixel((x,y))>127}
            self.assertEqual(found,{(x,y) for y in range(ROWS) for x in range(12) if rows[y][x]},letter)
    def test_an_ellipsis_is_the_games_full_stop_three_times(self):
        self.assertEqual(repeated((drawn({(1,8)}),3),3),(drawn({(1,8),(4,8),(7,8)}),9))
    def test_glyphs_come_from_the_named_font_file(self):
        raw=packed(drawn({(0,0),(11,11)}))
        text='DataRootTable:\n.4byte nameA\n.4byte wrap\nnameA:\n.string "kanji_a\\0"\nwrap:\n.string "SIRO"\n.4byte head\nhead:\n.4byte 1\n.4byte list\nlist:\n.4byte shape\n.byte 0x41, 0, 6, 0, 0, 0, 2, 0\nshape:\n.byte '+', '.join(map(str,raw))+'\n'
        self.assertEqual(glyphs(Archive(text,'DataRootTable')),{0x41:(drawn({(0,0),(11,11)}),6)})
    def test_every_window_colour_has_its_own_palette(self):
        self.assertEqual(sorted(PALETTES),['blue','green','pink','red','yellow'])

if __name__=='__main__': unittest.main()
