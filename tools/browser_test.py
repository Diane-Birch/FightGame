from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil,sys,subprocess
subprocess.run(['node','tools/pack.js'],check=True)
subprocess.run(['node','tools/smoke.js'],check=True)
failed=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
 for name in sys.argv[1:] or ('touch','keys','layout','timing','gestures','arena','victory','strike','feast','arts','audio','online','picker','webpicker','ttpicker','growth','titles','academy','foyer'):
  page=b.new_page(viewport={'width':1030,'height':663},offline=True)
  logs=[];errors=[]
  page.on('console',lambda m:logs.append(m.text))
  page.on('pageerror',lambda m:errors.append(m.stack))
  page.goto(Path('work/'+name+'QA.html').resolve().as_uri(),timeout=90000)
  if 'SMOKE PASS '+name not in logs or errors:
   print(name,errors,logs[-3:],page.locator('body').inner_text()[:150],flush=True);failed.append(name)
  else: print('PASS',name,flush=True)
  page.close()
 b.close()
assert not failed,failed
