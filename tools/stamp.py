"""Version stamp: gives every CSS and JS file a URL that changes when its contents change.

Without a build step, browsers can keep an old copy of a file (GitHub Pages lets them cache
for 10 minutes) and mix it with new ones right after a deploy. This rewrites index.html so
each file is loaded as `file?v=<hash of its contents>`:

  - stylesheet links and the main script get `?v=...` directly;
  - every other module goes through an import map, which maps the plain path that
    `import` statements use (./src/ui/dock.js) to the versioned one.

Changed files get new URLs and load fresh; unchanged files keep theirs and stay cached.
Browsers without import maps simply load the plain paths, as before.

    python3 tools/stamp.py           # update index.html
    python3 tools/stamp.py --check   # exit 1 if index.html is out of date

The pre-commit hook (tools/install-hooks.sh) runs this automatically.
"""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(ROOT, 'index.html')
START, END = '<!-- stamp:start -->', '<!-- stamp:end -->'


def version(rel):
    with open(os.path.join(ROOT, rel), 'rb') as f:
        return hashlib.sha1(f.read()).hexdigest()[:10]


def files(folder, ext):
    out = []
    for dirpath, _, names in os.walk(os.path.join(ROOT, folder)):
        for n in names:
            if n.endswith(ext):
                out.append(os.path.relpath(os.path.join(dirpath, n), ROOT).replace(os.sep, '/'))
    return sorted(out)


def stamped(html):
    # stylesheets and the entry script: version the URL directly
    for css in files('styles', '.css'):
        html = re.sub(r'href="%s(\?v=[0-9a-f]+)?"' % re.escape(css), 'href="%s?v=%s"' % (css, version(css)), html)
    html = re.sub(r'src="src/main\.js(\?v=[0-9a-f]+)?"', 'src="src/main.js?v=%s"' % version('src/main.js'), html)

    # every module: an import map from the plain path to the versioned one
    imports = {'./' + js: './%s?v=%s' % (js, version(js)) for js in files('src', '.js')}
    block = '%s\n<script type="importmap">\n%s\n</script>\n%s' % (
        START, json.dumps({'imports': imports}, indent=1), END)
    if START in html:
        html = re.sub(re.escape(START) + '.*?' + re.escape(END), lambda _: block, html, flags=re.S)
    else:
        # the import map must come before any module script; put it at the end of <head>
        html = html.replace('</head>', block + '\n</head>', 1)
    return html


if __name__ == '__main__':
    with open(INDEX, encoding='utf-8') as f:
        old = f.read()
    new = stamped(old)
    if '--check' in sys.argv:
        sys.exit(0 if new == old else 1)
    if new != old:
        with open(INDEX, 'w', encoding='utf-8') as f:
            f.write(new)
        print('index.html: versions updated')
    else:
        print('index.html: already up to date')
