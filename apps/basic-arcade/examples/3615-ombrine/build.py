"""Build the offline player and the release 7 cartridge from the BASIC source."""
from pathlib import Path
import json
import sys

here = Path(__file__).resolve().parent
runtime = here.parents[1] / 'files'
out = Path(sys.argv[1]) if len(sys.argv)>1 else here
out.mkdir(exist_ok=True, parents=True)
code = (here / '3615-Ombrine.bas').read_text()
cartridge = dict(format='basic-arcade', version=2, target='c64', code=code)
(out / '3615-Ombrine.json').write_text(json.dumps(cartridge, ensure_ascii=False))
html = (here / 'player.html').read_text()
for key, value in {
    'LICENSE': (runtime/'LICENSE.txt').read_text(),
    'ENGINE': '\n'.join((runtime/f).read_text() for f in ('targets.js','classic.js')),
    'SOURCE': json.dumps(code),
}.items():
    html = html.replace('/*'+key+'*/', value.replace('</script>', r'<\/script>'))
(out / '3615-Ombrine.html').write_text(html)
