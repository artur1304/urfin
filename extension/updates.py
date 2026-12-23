"""Create the Firefox update feed only from a Mozilla-signed package."""
import sys,json,zipfile,hashlib
from pathlib import Path
xpi=Path(sys.argv[1])
with zipfile.ZipFile(xpi) as z:
 if 'META-INF/mozilla.rsa' not in z.namelist():raise ValueError('Missing Mozilla signature file')
 manifest=json.loads(z.read('manifest.json'))
 base=json.loads(Path('dist/firefox/manifest.json').read_text())
 if manifest!=base:raise ValueError('Unexpected manifest')
 for name in z.namelist():
  if name.startswith('META-INF/'):continue
  if name not in {p.name for p in Path('dist/firefox').iterdir()} or z.read(name)!=(Path('dist/firefox')/name).read_bytes():raise ValueError(name)
 for path in Path('dist/firefox').iterdir():
  if path.name not in z.namelist():raise ValueError(path.name)
version=manifest['version']
addon=manifest['browser_specific_settings']['gecko']['id']
item=dict(version=version,update_link=f'https://github.com/artur1304/urfin/releases/download/v{version}/Urfin.xpi',
          update_hash='sha256:'+hashlib.sha256(xpi.read_bytes()).hexdigest())
Path('dist/updates.json').write_text(json.dumps({'addons':{addon:{'updates':[item]}}},indent=2))
