"""Collect the weekly posts written through the site's New post form (data/posts/*.md) into data/posts.json.

Each file: a few `key: value` lines between `---` lines (title, season, week, date), then the message."""
import glob
import json
import os
import re

ROOT = os.path.join(os.path.dirname(__file__), '..', 'data')
posts = []
for path in sorted(p for p in glob.glob(os.path.join(ROOT, 'posts', '*.md')) if os.path.basename(p) != 'README.md'):
    text = open(path, encoding='utf-8').read().replace('\r\n', '\n')
    head, body = {}, text
    m = re.match(r'^---\n(.*?)\n---\n?(.*)$', text, re.S)
    if m:
        for line in m.group(1).split('\n'):
            if ':' in line:
                k, v = line.split(':', 1)
                head[k.strip().lower()] = v.strip()
        body = m.group(2)
    num = lambda v, d: int(v) if str(v).strip().lstrip('-').isdigit() else d
    posts.append(dict(id='post-' + os.path.splitext(os.path.basename(path))[0], season=num(head.get('season'), 0),
                      week=num(head.get('week'), 0), date=head.get('date') or None,
                      title=head.get('title') or 'Update', body=body.strip(), images={}))
with open(os.path.join(ROOT, 'posts.json'), 'w', encoding='utf-8') as f:
    json.dump(posts, f, ensure_ascii=False, indent=1)
print(len(posts), 'posts')
