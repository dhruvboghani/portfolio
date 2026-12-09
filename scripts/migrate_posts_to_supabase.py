#!/usr/bin/env python3
"""Migrate all markdown posts in content/posts/*.md into Supabase public.blog_posts."""
import os, re, glob, json, urllib.request, urllib.error

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def load_env():
    env_path = os.path.join(ROOT, '.env')
    if os.path.isfile(env_path):
        for line in open(env_path, encoding='utf-8'):
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            k, v = line.split('=', 1)
            os.environ.setdefault(k.strip(), v.strip())

def parse_posts():
    rows = []
    for path in sorted(glob.glob(os.path.join(ROOT, 'content/posts/*.md'))):
        raw = open(path, encoding='utf-8').read()
        m = re.match(r'---\n(.*?)\n---\n(.*)', raw, re.S)
        if not m:
            continue
        fm = {}
        for line in m.group(1).split('\n'):
            if ':' in line:
                k, v = line.split(':', 1)
                fm[k.strip()] = v.strip()
        body = m.group(2).strip()
        slug = re.sub(r'^\d{4}-\d\d-\d\d-', '', os.path.splitext(os.path.basename(path))[0])
        tags = [t.strip() for t in fm.get('tags', '').split(',') if t.strip()]
        rows.append({
            'slug': slug,
            'title': fm['title'],
            'description': fm['description'],
            'content_md': body,
            'tags': tags,
            'published_at': fm['date'],
            'updated_at': fm.get('updated') or fm['date'],
            'reading_mins': max(1, round(len(body.split()) / 200)),
            'draft': fm.get('draft', '').lower() == 'true',
        })
    return rows

def main():
    load_env()
    url = os.environ.get('SUPABASE_URL', '').rstrip('/')
    key = os.environ.get('SUPABASE_SECRET_KEY') or os.environ.get('SUPABASE_SERVICE_ROLE_KEY')
    if not url or not key:
        raise SystemExit('Missing SUPABASE_URL or SUPABASE_SECRET_KEY in environment/.env')

    rows = parse_posts()
    print(f'Parsed {len(rows)} markdown posts. Uploading to Supabase...')
    endpoint = f'{url}/rest/v1/blog_posts?on_conflict=slug'
    headers = {
        'apikey': key,
        'Authorization': f'Bearer {key}',
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal',
    }
    # Batch in chunks of 25
    for i in range(0, len(rows), 25):
        batch = rows[i:i+25]
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(batch).encode('utf-8'),
            headers=headers,
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                print(f'  Uploaded batch {i+1}-{i+len(batch)}: HTTP {resp.status}')
        except urllib.error.HTTPError as e:
            body = e.read().decode('utf-8', 'replace')
            raise SystemExit(f'Supabase error HTTP {e.code}: {body}')
    print('Migration complete!')

if __name__ == '__main__':
    main()
