"""Legacy offline builds only. Repackage unchanged v0.7 WebView wrappers from a local directory.
Usage from source root: python tools/mobile.py ../base
No SDK or private key is shipped. Use android.ps1 for a persistent test signer.
"""
from pathlib import Path
from hashlib import sha256
import datetime as dt,struct,plistlib,zipfile,sys,re,io
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import rsa,padding
from cryptography.x509.oid import NameOID
from verify_delivery import u,q,lp,digest,pos,cd_offset,der,alg,public,verify,magic
base=Path(sys.argv[1])
version=re.search('android:versionName="([^"]+)"',Path('android/AndroidManifest.xml').read_text()).group(1)
code=int(re.search('android:versionCode="(\\d+)"',Path('android/AndroidManifest.xml').read_text()).group(1))
if code >= 23:
 raise SystemExit('Online builds require new native wrappers. Set HOTPOT_ORIGIN and run tools/release.ps1.')
prefix='Hotpot-v'+version.removesuffix('.0')
assert prefix!='Hotpot-v0.7' and len(version)==5
html=Path('Play.html').read_bytes()
Path(prefix+'.html').write_bytes(html)
ipa=Path(prefix+'-unsigned.ipa')
with zipfile.ZipFile(base/'Hotpot-v0.7-unsigned.ipa') as src,zipfile.ZipFile(ipa,'w') as out:
 for info in src.infolist():
  data=src.read(info)
  if info.filename.endswith('/Play.html'):data=html
  if info.filename.endswith('Info.plist'):
   obj=plistlib.loads(data);obj.update(CFBundleVersion=str(code),CFBundleShortVersionString=version)
   data=plistlib.dumps(obj)
  out.writestr(info,data)
with zipfile.ZipFile(ipa) as z:
 assert not any('CodeSignature' in n for n in z.namelist())
 assert z.getinfo('Payload/Hotpot.app/Hotpot').external_attr>>16 & 0o111
 assert z.read('Payload/Hotpot.app/Hotpot')[:8]==bytes.fromhex('cffaedfe0c000001')
 assert plistlib.loads(z.read('Payload/Hotpot.app/Info.plist'))['CFBundleShortVersionString']==version
 assert z.read('Payload/Hotpot.app/Play.html')==html and z.testzip() is None

buf=io.BytesIO()
with zipfile.ZipFile(base/'Hotpot-v0.7-test.apk') as src,zipfile.ZipFile(buf,'w') as out:
 for entry in src.infolist():
  name=entry.filename
  if name.startswith('META-INF/'):continue
  data=src.read(entry)
  if name=='AndroidManifest.xml':
   for old,new in [('0.7.0'.encode('utf-16le'),version.encode('utf-16le')),(u(0x10000008)+u(7),u(0x10000008)+u(code))]:
    assert data.count(old)==1
    data=data.replace(old,new)
  if name=='assets/Play.html':data=html
  info=zipfile.ZipInfo(name);info.compress_type=entry.compress_type
  if info.compress_type==0:
   pad=(-(buf.tell()+30+len(name)))%4
   if pad:info.extra=struct.pack('<HH',0xffff,pad)+bytes(pad)
  out.writestr(info,data)
raw=buf.getvalue();e=raw[-22:];assert e[:4]==b'PK\x05\x06'
off=pos(e,16);data,cd=raw[:off],raw[off:-22]
# Single APK Signature Scheme v2 signer, SHA256 with RSA PKCS#1 v1.5.
key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
who=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'Hotpot Offline Test '+version)])
now=dt.datetime.now(dt.timezone.utc)
cert=x509.CertificateBuilder().subject_name(who).issuer_name(who).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now-dt.timedelta(days=30)).not_valid_after(now+dt.timedelta(days=730)).sign(key,hashes.SHA256())
signed=lp(lp(alg+lp(digest(data,cd,e))))+lp(lp(cert.public_bytes(der)))+lp(b'')
sig=key.sign(signed,padding.PKCS1v15(),hashes.SHA256())
signer=lp(signed)+lp(lp(alg+lp(sig)))+lp(public(key.public_key()))
pair=u(0x7109871a)+lp(lp(signer))
pairs=q(len(pair))+pair
size=q(len(pairs)+24)
block=size+pairs+size+magic
apk=Path(prefix+'-test.apk')
apk.write_bytes(data+block+cd+cd_offset(e,off+len(block)))

verify(apk.read_bytes())
bad=bytearray(apk.read_bytes());bad[1300]^=1
try:verify(bytes(bad))
except AssertionError:pass
else:raise RuntimeError('Corruption not detected')
with zipfile.ZipFile(apk) as z:
 for f in z.infolist():
  if f.compress_type==0:assert (f.header_offset+30+len(f.filename)+len(f.extra))%4==0
 assert z.testzip() is None and z.read('assets/Play.html')==html
 assert version.encode('utf-16le') in z.read('AndroidManifest.xml')
print('PASS unsigned arm64 wrapper, v2 self-check, mutation rejection and ZIP alignment')
