"""Build browser-native extensions without downloading executable code."""
from pathlib import Path
import ast,html,json, zipfile, zlib, struct, math, sys
root=Path(__file__).resolve().parent
source=root/'extension'
out=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'dist'
version='0.22'
local='--local' in sys.argv[2:]
def icon(n):
 def chunk(t,d):
  return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
 raw=bytearray()
 for y in range(n):
  raw.append(0)
  for x in range(n):
   a,b=abs((x+.5)/n-.5),abs((y+.5)/n-.5)
   r=math.hypot(a,b)
   if math.hypot(max(0,a-.3),max(0,b-.3))>.2: color=(0,0,0,0)
   elif .255<r<.322 or r<.08 or min(a,b)<.034 and .19<r<.43: color=(193,250,88,255)
   else: color=(20,22,28,255)
   raw.extend(color)
 return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',n,n,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(raw))+chunk(b'IEND',b'')
icons={str(n):f'{n}.png' for n in (16,32,48,96,128)}
for target in ['firefox','chromium','safari']:
 dest=out/target
 dest.mkdir(parents=True,exist_ok=True)
 manifest=dict(manifest_version=3,name='Урфин · Повелители стихий',version=version,
  description='Панель для Нашествия Урфина на elem.mobi. Автоматизирует атаки с лимитами игрового золота после подтверждения запуска.',
  icons=icons,action=dict(default_title='Урфин',default_popup='popup.html',default_icon=icons),
  content_scripts=[dict(matches=['https://elem.mobi/urfin/*'],js=['urfin.js'],run_at='document_end')])
 if target=='firefox':
  manifest['browser_specific_settings']={'gecko':{'id':'urfin@artur1304.github.io','strict_min_version':'142.0','update_url':'https://github.com/artur1304/urfin/releases/latest/download/updates.json','data_collection_permissions':{'required':['none']}}}
 script=(root/'Urfin.user.js').read_text().split('// ==/UserScript==\n')[1]
 assert script.count('const host=document.createElement')==1
 script=script.replace("const host=document.createElement", "if(document.getElementById('urfin-extension'))return;\nconst host=document.createElement")
 script=script.replace('document.body.append(host);',"host.id='urfin-extension';\ndocument.body.append(host);")
 # Generate a static template. Only textContent receives user settings.
 fields=ast.literal_eval(script.split('const fields=')[1].split(';')[0])
 rows=[]
 for i,(name,lo,hi) in enumerate(fields):
  if i==0:rows.append('<h4>ЛИМИТЫ · ЗОЛОТО</h4>')
  if i==3:rows.append('<small>0 — без трат. Автобой ограничен ценой атаки.</small><h4>ТАКТИКА</h4>')
  rows.append(f'<label>{html.escape(name)}<input id="opt{i}" type="number" inputmode="numeric" min="{lo}" max="{hi}" step="1"></label>')
 script=script[:script.index('${fields.map')]+''.join(rows)+script[script.index('<small>1 — экономия'):]
 script=script.replace('${MAX_GOLD}','').replace('${BOSS_BUDGET}','')
 script=script.replace('const header=ui', '''ui('#limit').textContent=String(MAX_GOLD);
ui('#budget').textContent=String(BOSS_BUDGET);
const header=ui''')
 if local:
  script=script.replace('BOSS_BUDGET = 90','BOSS_BUDGET = 60').replace('urfin.settings.public','urfin.settings.local')
 else:
  script=script.replace("const settingsKey='urfin.settings.public';","const settingsKey=localStorage.getItem('urfin.settings.local')!==null?'urfin.settings.local':'urfin.settings.public';")
 script=script.replace('const host=document.createElement',"""if(localStorage.getItem(settingsKey)===null&&!invalidPrefs)localStorage.setItem(settingsKey,JSON.stringify(prefs));
const host=document.createElement""")
 script=script.replace('urfin20.v22','urfin.extension.v22').replace('v0.22','v'+version)
 script=script.replace("startBtn.addEventListener('click',e=>{","startBtn.addEventListener('click',e=>{\n if(!e.isTrusted)return;")
 script=script.replace('if(invalidPrefs)stop(', (source/'bridge.js').read_text()+'\nif(invalidPrefs)stop(')
 assert script.count('onMessage.addListener')==1
 assets={'urfin.js':script.encode(),'manifest.json':json.dumps(manifest,ensure_ascii=False,indent=2).encode()}
 for f in ['popup.js','popup.html']:assets[f]=(source/f).read_bytes()
 for n,f in icons.items():assets[f]=icon(int(n))
 with zipfile.ZipFile(out/f'Urfin-{target}-{version}.zip','w') as archive:
  for name,data in assets.items():
   (dest/name).write_bytes(data)
   archive.writestr(zipfile.ZipInfo(name),data,compress_type=zipfile.ZIP_DEFLATED)
 print(target,version)
