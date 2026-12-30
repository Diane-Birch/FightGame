"""Read-only checks for the four release files.
Run python -B tools/verify_delivery.py Hotpot-v2.5.1 in their directory.
Online builds require Android SDK apksigner; the legacy v2 parser is offline only.
"""
from pathlib import Path
from hashlib import sha256
import sys,struct,re,plistlib,json,base64,os,subprocess
from urllib.parse import urlsplit
from zipfile import ZipFile
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import padding
if not __debug__:raise RuntimeError("Run without -O for verification.")
def u(n):return struct.pack('<I',n)
def q(n):return struct.pack('<Q',n)
def lp(b):return u(len(b))+b
def sha(b):return sha256(b).digest()
def digest(*sections):
 chunks=[]
 for s in sections:
  for i in range(0,len(s),1048576):chunks.append(sha(b'\xa5'+lp(s[i:i+1048576])))
 return sha(b'\x5a'+u(len(chunks))+b''.join(chunks))
def pos(b,i):return struct.unpack_from('<I',b,i)[0]
def take(b):
 n=pos(b,0);assert n<=len(b)-4
 return b[4:4+n],b[4+n:]
def only(b):
 x,tail=take(b);assert not tail;return x
def cd_offset(e,n):return e[:16]+u(n)+e[20:]
der=serialization.Encoding.DER
def public(k):return k.public_bytes(der,serialization.PublicFormat.SubjectPublicKeyInfo)
alg=u(0x103)
magic=b'APK Sig Block 42'
def verify(b):
 e=b[-22:];end=pos(e,16)
 assert b[end-16:end]==magic and b[end:end+4]==b'PK\x01\x02'
 size=struct.unpack_from('<Q',b,end-24)[0]
 start=end-size-8
 assert b[start:start+8]==q(size)
 pair=b[start+16:end-24]
 assert q(len(pair))==b[start+8:start+16] and pos(pair,0)==0x7109871a
 sd,rest=take(only(only(pair[4:])))
 sigs,pk=take(rest)
 digs,rest=take(sd);certs,attrs=take(rest)
 assert only(attrs)==b''
 k=x509.load_der_x509_certificate(only(certs)).public_key()
 assert public(k)==only(pk)
 sign=only(sigs);h=only(digs)
 assert sign[:4]==h[:4]==alg
 k.verify(only(sign[4:]),sd,padding.PKCS1v15(),hashes.SHA256())
 assert only(h[4:])==digest(b[:start],b[end:-22],cd_offset(e,start))

def check(prefix):
 files=[Path(prefix+s) for s in ('.html','-test.apk','-unsigned.ipa','.zip')]
 html,apk,ipa,src=files
 body=html.read_bytes()
 assets=json.loads(re.search(rb'window.pack=(.*?);</script>',body).group(1))
 with ZipFile(src) as z:
  assert z.testzip() is None and z.read('Play.html')==body
  names=z.namelist()
  assert len(names)==len(set(names))
  # Only the verbatim license in the comment may contain the OFL URL.
  license=z.read('mini/OFL.txt').replace(b'\r\n',b'\n')
  assert b'*/' not in license and b'</script' not in license.lower()
  notice='/* Noto Sans SC — interface outlines\n'.encode()+license+b'*/'
  assert body.count(notice)==1
  assert not re.search(rb'<script[^>]+src=|https?://',body.replace(notice,b''),re.I)
  for n in ['NIGHT.md','README.md','mini/project.config.json','mini/game.json',
            'mini/Drum.glb','tools/drum.py','server/index.js','server/package.json','server/package-lock.json','server/test.js',
            'mini/duel.js','mini/sound.js','mini/game.js','android/ArenaActivity.java',
            'mini/ink.js','mini/Finery.bin','tools/engrave.py','tools/finery.py','tools/green.py',
            'mini/comic.js','mini/Strike.bin','tools/strike.py','tools/jubilee.py','mini/Jubilee.bin',
            'tools/ios.py','mini/Cabinet.bin','mini/Terraces.bin','mini/Views.bin','mini/Type.bin','mini/OFL.txt','mini/studio.js','mini/vector.js','mini/Feast.bin','mini/Boiling.bin','tools/boiling.py','mini/ChargeRing.bin','tools/charge_ring.py','tools/feast.py','mini/Victory.bin','tools/victory.py','mini/Guard.bin','tools/guard.py','mini/Knockout.bin','tools/knockouts.py','mini/Dodge.bin','tools/dodges.py','tools/wakes.py','tools/boot.js']:
   assert z.getinfo(n).file_size>10,n
   if n.endswith('.js') and n.startswith('mini/'):assert z.read(n) in body
  for name in ('Hotpot-v3','Ringside','Phantoms','Impacts','Wakes','Dodges','Knockouts','Guard','Victory','Feast','BoilingPot','ChargeRing','Drum','Cabinet','Terraces','Jade','Finery','Jubilee'):
   assert z.getinfo('models/'+name+'.blend').file_size>1000
  print('WeChat bytes',sum(z.getinfo(n).file_size for n in names if n.startswith('mini/')))
  for n in names:
   if n.startswith('mini/'):
    assert Path(n).suffix.lower() not in {'.jpg','.jpeg','.png','.bmp','.webp','.svg','.gif','.avif'},n
   if n.startswith('mini/') and n.endswith(('.bin','.glb')):
    assert base64.b64decode(assets[n[5:]].split(',')[-1],validate=True)==z.read(n)
  assert len(assets['sounds'])>=27
  xml=z.read('android/AndroidManifest.xml').decode()
  version=re.search('android:versionName="([^"]+)"',xml).group(1)
  code=re.search('android:versionCode="([0-9]+)"',xml).group(1)
  if int(code)>=25:
   assert z.read('mini/netplay.js') in body
   assert 'tools/netplay.test.js' in names
  assert prefix.endswith('v'+version.removesuffix('.0'))
 with ZipFile(ipa) as z:
  root='Payload/Hotpot.app/'
  assert z.testzip() is None and z.read(root+'Play.html')==body
  assert not any('CodeSignature' in n for n in z.namelist())
  info=plistlib.loads(z.read(root+'Info.plist'))
  assert (info['CFBundleShortVersionString'],info['CFBundleVersion'])==(version,code)
  if int(code)>=24:
   assert info['CADisableMinimumFrameDurationOnPhone'] is True
   assert 'Detail.bin' in assets
  assert (z.getinfo(root+'Hotpot').external_attr>>16)&0o111
  macho=z.read(root+'Hotpot');assert macho[:8]==bytes.fromhex('cffaedfe0c000001')
  offset=32;commands=[]
  for _ in range(pos(macho,16)):
   cmd,size=struct.unpack_from('<II',macho,offset);commands.append(cmd)
   assert size>=8;offset+=size
  assert offset==32+pos(macho,20) and 0x1d not in commands and 0x80000028 in commands
 online=int(code)>=23
 if online:
  jar=Path(os.environ['ANDROID_HOME'])/'build-tools/36.0.0/lib/apksigner.jar'
  java=Path(os.environ.get('JAVA_HOME',r'D:\SOFTWARE\Android-Studio\jbr'))/'bin/java.exe'
  subprocess.run([str(java) if java.exists() else 'java','-jar',str(jar),'verify','--verbose',str(apk)],check=True)
  assert b'loadSimulatedRequest:responseHTMLString:' in macho and b'/arena/v1' in body
 else:verify(apk.read_bytes())
 with ZipFile(apk) as z:
  assert z.testzip() is None and z.read('assets/Play.html')==body
  assert z.read('classes.dex').startswith(b'dex\n')
  manifest=z.read('AndroidManifest.xml')
  if online:
   origin=z.read('assets/arena.url')
   assert origin+b'\0' in macho
   assert 'android.permission.INTERNET'.encode('utf-16le') in manifest
   assert info['CFBundleIdentifier'].encode('utf-16le') in manifest
   assert 'res/xml/arena_network.xml' in z.namelist()
   url=urlsplit(origin.decode('ascii'))
   exceptions=info['NSAppTransportSecurity'].get('NSExceptionDomains',{})
   assert exceptions==({url.hostname:{'NSExceptionAllowsInsecureHTTPLoads':True}} if url.scheme=='http' else {})
  assert version.encode('utf-16le') in manifest and u(0x10000008)+u(int(code)) in manifest
  # zipalign can pad the local header without changing the central directory.
  with apk.open('rb') as stream:
   for f in z.infolist():
    if f.compress_type or f.is_dir():continue
    stream.seek(f.header_offset+26)
    name_len,extra_len=struct.unpack('<HH',stream.read(4))
    assert (f.header_offset+30+name_len+extra_len)%4==0,f.filename
 for path in files:print(path,path.stat().st_size,sha256(path.read_bytes()).hexdigest())
 print('PASS identical HTML across four artifacts, source inventory, ARM64, Android signature',version,code)

if __name__=='__main__':check(sys.argv[1])
