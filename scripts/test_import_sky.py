import json, tempfile, unittest
from pathlib import Path
from import_sky import place, save_manifest, with_places
from sky_cache import fetch

class SkyImportTests(unittest.TestCase):
    def test_sources_are_named_like_their_cached_files(self):
        with tempfile.TemporaryDirectory() as temp:
            (Path(temp)/'MAP_BG_d17p11a.bma').write_bytes(b'native')
            raw, source = fetch('MAP_BG/d17p11a.bma', temp)
            self.assertEqual((raw,source['file']),(b'native','MAP_BG_d17p11a.bma'))
    def test_places_are_added_once_and_the_rest_of_the_pack_stays(self):
        result=dict(background='pool.png',size=[8,16],layers=[dict(src='pool-p1.png',x=1,y=2,w=3,h=4,frames=2,durations=[5,5])])
        pool=place(dict(id='pool',name='Pool'),result)
        self.assertEqual((pool['file'],pool['width'],pool['height'],pool['layers'][0]['file']),('maps/pool.png',8,16,'maps/pool-p1.png'))
        pack=dict(sprites=[1],maps=[dict(id='forest'),dict(id='pool')],files=[dict(file='a',sha256='old')])
        changed=with_places(pack,[pool],[dict(file='a',sha256='new'),dict(file='b')])
        self.assertEqual([entry['id'] for entry in changed['maps']],['forest','pool']);self.assertEqual(changed['files'],[dict(file='a',sha256='new'),dict(file='b')]);self.assertEqual(changed['sprites'],[1])
    def test_a_manifest_that_is_too_large_leaves_the_old_one(self):
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/'manifest.json';save_manifest(path,dict(maps=[1]))
            with self.assertRaisesRegex(ValueError,'too large'): save_manifest(path,dict(files='x'*16_000_000))
            self.assertEqual(json.loads(path.read_text(encoding='utf-8')),dict(maps=[1]))

if __name__=='__main__': unittest.main()
