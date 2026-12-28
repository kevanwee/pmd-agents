import json, tempfile, unittest
from pathlib import Path
from import_scenery import SKY_CREDIT, CREDIT, kept_receipts, kept_sky, receipt, save_manifest
from sky_cache import BASE, fetch

class SceneryUpgradeTests(unittest.TestCase):
    def test_sky_receipts_name_the_cached_file(self):
        with tempfile.TemporaryDirectory() as temp:
            (Path(temp)/'MAP_BG_d17p11a.bma').write_bytes(b'native')
            raw, source = fetch('MAP_BG/d17p11a.bma', temp)
            self.assertEqual(raw, b'native')
            self.assertEqual(receipt(source)['file'], 'sources/scenery/MAP_BG_d17p11a.bma')
    def test_rescue_receipts_use_the_url_name(self):
        self.assertEqual(receipt(dict(url='https://example.test/data/map_bg/H01P01.bpl', sha256='0'))['file'], 'sources/scenery/H01P01.bpl')
    def test_sky_maps_survive_an_import_without_the_sky_decoder(self):
        manifest=dict(maps=[dict(id='meadow',credit=CREDIT),dict(id='magmaplatform',credit=SKY_CREDIT)])
        self.assertEqual(kept_sky(manifest),[dict(id='magmaplatform',credit=SKY_CREDIT)])
        self.assertEqual(kept_sky({}),[])
    def test_receipts_written_with_the_wrong_sky_name_are_repaired_once(self):
        wrong=dict(file='sources/scenery/d17p11a.bma',source=BASE+'MAP_BG/d17p11a.bma')
        rescue=dict(file='sources/scenery/H01P01.bpl',source='https://example.test/H01P01.bpl')
        strip=dict(file='maps/magmaplatform.png',source=BASE+'MAP_BG/d17p11a.bma')
        kept=kept_receipts([wrong,dict(wrong),rescue,strip],replaced={'sources/scenery/other'})
        self.assertEqual(kept,[dict(wrong,file='sources/scenery/MAP_BG_d17p11a.bma'),rescue,strip])
        self.assertEqual(kept_receipts([rescue],replaced={rescue['file']}),[])
    def test_the_manifest_is_compact_and_never_too_large_to_load(self):
        with tempfile.TemporaryDirectory() as temp:
            path=Path(temp)/'manifest.json'
            save_manifest(path,dict(version=1,maps=[1,2]))
            self.assertEqual(path.read_text(encoding='utf-8'),'{"version":1,"maps":[1,2]}\n')
            with self.assertRaisesRegex(ValueError,'too large'): save_manifest(path,dict(files='x'*16_000_000))
            self.assertEqual(json.loads(path.read_text(encoding='utf-8')),dict(version=1,maps=[1,2]))

if __name__=='__main__': unittest.main()
