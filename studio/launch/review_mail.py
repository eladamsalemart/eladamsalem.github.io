#!/usr/bin/env python3
"""Review emails for Open Studio (stdlib only). Run by .github/workflows/review-mail.yml every 10 minutes.
Pending (artist page / virtual exhibition) -> the app's mailbox only. Approved / published / changes -> the artist.
Each mail once: a row in public.review_mail is claimed before sending. --dry-run prints instead of sending."""
import json, os, smtplib, ssl, sys, urllib.request, urllib.parse
from datetime import datetime, timezone, timedelta
from email.message import EmailMessage
from html import escape as esc

URL = 'https://hlpzqeosdavfuzjgpwhy.supabase.co'
SITE = 'https://eladamsalem.com/open-studio/'
BOX = 'ooopenstudio@gmail.com'
NEVER = {'eladamsalem1@gmail.com'}            # the owner's private address: no mail goes there
MAX_AGE = timedelta(days=3)                   # an older change is marked, not mailed
H = 'Helvetica,Arial,sans-serif'


def api(path, method='GET', body=None, prefer=None, key=None):
    h = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}
    if prefer:
        h['Prefer'] = prefer
    r = urllib.request.Request(URL + path, method=method, headers=h, data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(r, timeout=30) as f:
        t = f.read().decode()
        return json.loads(t) if t else None


def shell(title, lead, body_html, button, href):
    return ('<div style="background:#F6F1E7;padding:28px 0"><div style="max-width:460px;margin:0 auto;padding:32px 26px;background:#FFFDF8;color:#1B1A17;border-radius:18px">'
            f'<p style="font:700 15px {H};margin:0 0 30px;letter-spacing:-.01em">Open Studio</p>'
            f'<h1 style="font:400 28px/1.15 Georgia,serif;margin:0 0 12px">{esc(title)}</h1>'
            f'<p style="font:16px/1.5 {H};margin:0 0 22px;color:#3F3B35">{lead}</p>{body_html}'
            f'<p style="margin:0"><a href="{esc(href)}" style="display:inline-block;background:#1B1A17;color:#F6F1E7;font:600 16px {H};padding:14px 26px;border-radius:999px;text-decoration:none">{esc(button)}</a></p>'
            '</div></div>')


def render(ev):
    """ev: kind (artist|show), status, artist (name), title, slug, note. Returns (subject, text, html, to_box)."""
    what = 'page' if ev['kind'] == 'artist' else f"exhibition ‘{ev['title']}’"
    st, name = ev['status'], ev['artist'] or 'An artist'
    if st == 'pending':
        subject = f"{name} sent {what} for review"
        link = SITE + '#/admin'
        text = f"{subject}.\n\nOpen the control room queue:\n{link}\n"
        return subject, text, shell('Waiting for review', f"<b>{esc(name)}</b> sent {esc(what)} for review.", '', 'Open the queue', link), True
    if st in ('approved', 'published'):
        if ev['kind'] == 'artist':
            subject, link = 'Your Open Studio page is live', SITE + '#/artist/' + ev['slug']
            title, lead, btn = 'Your page is live', 'Your page is approved and visible to everyone now.', 'See your page'
        else:
            subject, link = f"Your exhibition ‘{ev['title']}’ is live", SITE + f"#/exhibition/{ev['slug']}/space"
            title, lead, btn = 'Your exhibition is live', f"‘{esc(ev['title'])}’ is approved. You can walk in now.", 'Walk in'
        return subject, f"{subject}.\n\n{btn}:\n{link}\n", shell(title, lead, '', btn, link), False
    note = (ev['note'] or '').strip()
    subject = 'A note on your Open Studio page' if ev['kind'] == 'artist' else f"A note on your exhibition ‘{ev['title']}’"
    link = SITE + '#/studio'
    quote = (f'<p style="font:italic 17px/1.5 Georgia,serif;margin:0 0 24px;padding-left:14px;border-left:3px solid #D8CFBD;color:#1B1A17">{esc(note)}</p>' if note else '')
    text = f"{subject}.\n\n{note or 'A few changes are needed before it goes live.'}\n\nOpen your studio:\n{link}\n"
    return subject, text, shell('A few changes first', f"Before your {esc(what)} goes live, we have a note:", quote, 'Open my studio', link), False


def collect(key):
    """Events to consider (kind, row_id, status, round, when, slug, title, note, owner, name)."""
    out = []
    for a in api('/rest/v1/artists?select=id,slug,name,status,note,sent_at,updated_at&status=in.(pending,changes,approved)', key=key):
        out.append(dict(kind='artist', row_id=a['id'], status=a['status'], round=rnd(a['sent_at']), slug=a['slug'], title='', note=a['note'], owner=a['id'], name=a['name'],
                        when=a['sent_at'] if a['status'] == 'pending' else a['updated_at']))
    for v in api('/rest/v1/virtual_shows?select=id,owner_id,kind,slug,title,status,note,sent_at,updated_at&kind=eq.artist&status=in.(pending,changes,published)', key=key):
        out.append(dict(kind='show', row_id=v['id'], status=v['status'], round=rnd(v['sent_at']), slug=v['slug'] or v['id'], title=v['title'] or 'Untitled', note=v['note'], owner=v['owner_id'], name=None,
                        when=v['sent_at'] if v['status'] == 'pending' else v['updated_at']))
    return out


def parse(t):
    try:
        return datetime.fromisoformat(t.replace('Z', '+00:00'))
    except Exception:
        return None


def rnd(t):
    d = parse(t or '')
    return d.astimezone(timezone.utc).strftime('%Y%m%d%H%M%S') if d else ''


def main(dry):
    key = os.environ.get('SUPABASE_SECRET_KEY', '')
    if not key:
        sys.exit('SUPABASE_SECRET_KEY is not set')
    done = {(r['kind'], r['row_id'], r['status'], r['round']) for r in api('/rest/v1/review_mail?select=kind,row_id,status,round&limit=100000', key=key)}
    first = not done          # an empty table: everything that exists is old
    names = {a['id']: a['name'] for a in api('/rest/v1/artists?select=id,name', key=key)}
    now, sent = datetime.now(timezone.utc), 0
    for e in collect(key):
        k = (e['kind'], e['row_id'], e['status'], e['round'])
        if k in done:
            continue
        t = parse(e['when'] or '')
        old = first or (t is not None and now - t > MAX_AGE)
        e['artist'] = e['name'] or names.get(e['owner'])
        sub, text, html, to_box = render(e)
        to = BOX
        if not to_box and not old:
            try:
                to = api('/auth/v1/admin/users/' + e['owner'], key=key).get('email')
            except Exception as ex:
                print('no email for', e['owner'], ex)
                to = None
        if old or not to or to.lower() in NEVER:
            print('skip (' + ('old' if old else 'no recipient') + '):', k)
            if not dry:
                api('/rest/v1/review_mail', 'POST', [dict(kind=k[0], row_id=k[1], status=k[2], round=k[3], how='skipped')], 'resolution=ignore-duplicates', key)
            continue
        if dry:
            print(f'DRY-RUN to {to}: {sub}')
            continue
        claim = api('/rest/v1/review_mail', 'POST', [dict(kind=k[0], row_id=k[1], status=k[2], round=k[3])], 'resolution=ignore-duplicates,return=representation', key)
        if not claim:
            continue          # another run took it
        m = EmailMessage()
        m['Subject'], m['From'], m['To'] = sub, f'Open Studio <{BOX}>', to
        m.set_content(text)
        m.add_alternative(html, subtype='html')
        try:
            with smtplib.SMTP_SSL('smtp.gmail.com', 465, context=ssl.create_default_context(), timeout=30) as s:
                s.login(BOX, os.environ['ART_MAIL_PASSWORD'])
                s.send_message(m)
            sent += 1
            print('sent to', to, ':', sub)
        except Exception as ex:
            print('send failed, will retry:', ex)
            q = urllib.parse.urlencode({'kind': 'eq.' + k[0], 'row_id': 'eq.' + k[1], 'status': 'eq.' + k[2], 'round': 'eq.' + k[3]})
            api('/rest/v1/review_mail?' + q, 'DELETE', key=key)
    print(f'review mail: {sent} sent' + (' (first run: nothing mailed for old rows)' if first else ''))


if __name__ == '__main__':
    main('--dry-run' in sys.argv)
