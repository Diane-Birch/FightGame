from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from hashlib import sha256
import re,base64,json

def read(name):return Path(name).read_bytes()
version=re.search(r'Hotpot-v([0-9.]+)\.html',Path('tools/ios.py').read_text(encoding='utf-8')).group(1)
prefix='Hotpot-v'+version
game=read(prefix+'.html')
assert read('Play.html')==game
assert read('mini/netplay.js') in game and read('mini/game.js') in game and read('mini/duel.js') in game and read('mini/sound.js') in game
assets=json.loads(re.search(b'window.pack=(.*?);</script>',game).group(1))
assert len(assets['sounds'])>=27 and {'slip','drive'}<=assets['sounds'].keys()
assert all(len(base64.b64decode(s,validate=True))%2==0 for s in assets['sounds'].values())
for file in Path('mini').iterdir():
    if file.suffix in ('.bin','.glb'):
        assert base64.b64decode(assets[file.name].split(',')[-1])==file.read_bytes()
for file,web in [(prefix+'-unsigned.ipa','Payload/Hotpot.app/Play.html'),(prefix+'-test.apk','assets/Play.html')]:
    with ZipFile(file) as z:
        assert z.testzip() is None and z.read(web)==game
print('Identical HTML embedded in APK, IPA and browser',sha256(game).hexdigest())
picked=[Path(p) for p in ['NIGHT.md','README.md','Play.html','models/Hotpot-v3.blend','models/Ringside.blend','models/Phantoms.blend','models/Impacts.blend','models/Feast.blend','models/BoilingPot.blend','models/ChargeRing.blend','models/Victory.blend','models/Guard.blend','models/Knockouts.blend','models/Dodges.blend','models/Wakes.blend','art/Impact.png','art/Phantoms.png','art/Icon.png','art/Duo-v2.png']]
picked.extend(Path('models')/(name+'.blend') for name in ['Drum','Cabinet','Terraces','Jade','Finery','Jubilee'])
picked.extend([Path('mini/OFL.txt'),Path('docs/modeling.md'),Path('docs/ui-assets.json')])
picked.extend(sorted(Path('art/reference').glob('*.*')))
picked.extend(sorted(f for f in Path('server').glob('*') if f.suffix in {'.js','.json','.md'}))
picked+=sorted(Path('art').glob('*-v6.*'))+sorted(Path('art').glob('*-v7.*'))
picked+=sorted(Path('qa').glob('v*/*.png'))
for d in ['mini','android','tools']:
    picked+=[p for p in sorted(Path(d).iterdir()) if p.is_file() and not p.name.startswith('.') and p.suffix in {'.py','.js','.ps1','.xml','.java','.json','.jpg','.png','.glb','.bin','.md'}]
name=prefix+'.zip'
with ZipFile(name,'w',compression=ZIP_DEFLATED,compresslevel=8) as z:
    for p in picked:z.write(p,p.as_posix())
with ZipFile(name) as z:
    assert z.testzip() is None
    for p in picked:assert z.read(p.as_posix())==p.read_bytes()
    assert all(x in z.namelist() for x in ['mini/sound.js','mini/Impact.bin','mini/Cabinet.bin','mini/Terraces.bin','mini/Views.bin','mini/Type.bin','mini/OFL.txt','mini/studio.js','mini/vector.js','mini/Feast.bin','mini/Boiling.bin','tools/boiling.py','mini/ChargeRing.bin','tools/charge_ring.py','tools/feast.py','mini/Victory.bin','tools/victory.py','mini/Guard.bin','tools/guard.py','mini/Knockout.bin','tools/knockouts.py','mini/Dodge.bin','tools/dodges.py','mini/Wake.bin','tools/wakes.py','models/Impacts.blend','models/Feast.blend','models/BoilingPot.blend','models/ChargeRing.blend','models/Victory.blend','models/Guard.blend','models/Knockouts.blend','models/Dodges.blend','models/Wakes.blend','tools/impacts.py','mini/Phantom.bin','models/Phantoms.blend','tools/phantoms.py','mini/Gallery.bin','models/Ringside.blend','tools/stands.py','tools/ios.py','art/Layout-v6.png','mini/game.js','mini/game.json','mini/project.config.json'])
    for path in ['mini/ink.js','mini/Finery.bin','models/Finery.blend','models/Jade.blend',
                 'mini/comic.js','mini/Strike.bin','tools/strike.py','tools/jubilee.py','models/Jubilee.blend','mini/Jubilee.bin',
                 'tools/engrave.py','tools/finery.py','tools/green.py']:
        assert path in z.namelist(),path
    print(name,len(picked),Path(name).stat().st_size)
