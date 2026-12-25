"""Lay shoot.js's stills out as contact sheets, and its frames as a side-by-side animation.
  python -P sheet.py look  DIR OUT.png                 every look_* still in DIR in a row
  python -P sheet.py sheet DIR OUTDIR                  chop_<class>.png (old over new, game camera and close), chop_impact_all.png
  python -P sheet.py video DIR OUT.webp [class]        old left, new right
  python -P sheet.py trade DIR OUT.png trade tag,tag   trade.js strip's rows (a tag: warden, warden_old, warden_game)
  python -P sheet.py fvideo DIR OUT.webp               fight.js video's frames, before left, after right
  python -P sheet.py tvideo DIR OUT.webp trade class   trade.js video's frames, old left, new right"""
import glob, os, sys
from PIL import Image, ImageDraw, ImageFont

MOMENTS = [-0.72, -0.45, -0.24, -0.12, -0.05, 0, 0.1, 0.32]
PEOPLE = dict(warden='Human', reaver='Half-Orc', vow='Dwarf', stalker='Wood Elf', pyro='Gnome', purse='Halfling', hex='Tiefling', lantern='Dragonborn')
def font(n):
    try: return ImageFont.truetype('arial.ttf', n)
    except Exception: return ImageFont.load_default()
def fit(im, h): return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
def row(ims, h):
    ims = [fit(i, h) for i in ims]; out = Image.new('RGB', (sum(i.width for i in ims), h)); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.width
    return out
def stack(rows, labels=None):
    W = max(r.width for r in rows); pad = 26 if labels else 0; out = Image.new('RGB', (W, sum(r.height + pad for r in rows)), (16, 16, 18)); d = ImageDraw.Draw(out); y = 0
    for k, r in enumerate(rows):
        if labels: d.text((8, y + 4), labels[k], fill=(235, 225, 190), font=font(17)); y += pad
        out.paste(r, (0, y)); y += r.height
    return out

def main():
    mode, D = sys.argv[1], sys.argv[2]
    if mode == 'row':   # row out.png columns files... (walk.js)
        k = int(sys.argv[3]); fs = sys.argv[4:]; im = [Image.open(f).convert('RGB') for f in fs]; h = 440; stack([row(im[i:i + k], h) for i in range(0, len(im), k)]).save(D); print(D); return
    if mode == 'look':
        fs = sorted(glob.glob(os.path.join(D, 'look_*.png'))); row([Image.open(f) for f in fs], 480).save(sys.argv[3]); print(sys.argv[3], len(fs))
    elif mode == 'sheet':
        out = sys.argv[3]; os.makedirs(out, exist_ok=True)
        for cls in ('warden', 'reaver'):
            rows, labels = [], []
            for cam, h in (('game', 250), ('close', 380)):
                for tag in ('old', 'new'):
                    rows.append(row([Image.open(os.path.join(D, '%s_%s_%s_%d.png' % (cls, tag, cam, k))) for k in range(8)], h))
                    labels.append('%s - %s - %s camera - seconds around the impact: %s' % (PEOPLE[cls], 'OLD (hand-typed keys)' if tag == 'old' else 'NEW (recorded motion)', 'the game\'s' if cam == 'game' else 'close', '  '.join('%+.2f' % m for m in MOMENTS)))
            p = os.path.join(out, 'chop_%s.png' % cls); stack(rows, labels).save(p); print(p)
        rows = [row([Image.open(os.path.join(D, '%s_%s_close_5.png' % (c, tag))) for c in PEOPLE], 400) for tag in ('old', 'new')]
        p = os.path.join(out, 'chop_impact_all.png'); stack(rows, ['OLD at the impact: ' + ', '.join(PEOPLE.values()), 'NEW at the impact: ' + ', '.join(PEOPLE.values())]).save(p); print(p)
    elif mode == 'strip':   # strip DIR OUT.png cls,cls: shoot.js strip's twelve moments, a row a body
        out = sys.argv[3]; rows = [row([Image.open(f) for f in sorted(glob.glob(os.path.join(D, 'strip_%s_*.png' % c)))], 300) for c in sys.argv[4].split(',')]
        stack(rows, ['%s - twelve moments from -0.50 to +0.10 s' % PEOPLE[c] for c in sys.argv[4].split(',')]).save(out); print(out)
    elif mode == 'trade':
        tags = sys.argv[5].split(','); rows = [row([Image.open(f) for f in sorted(glob.glob(os.path.join(D, 'tr_%s_%s_[0-9][0-9].png' % (sys.argv[4], c))))], int(sys.argv[6]) if len(sys.argv) > 6 else 330) for c in tags]
        stack(rows, ['%s - %s %s' % (sys.argv[4], PEOPLE[c.split('_')[0]], ' '.join(c.split('_')[1:])) for c in tags]).save(sys.argv[3]); print(sys.argv[3])
    elif mode == 'tvideo':
        tr, cls = sys.argv[4], sys.argv[5]; fr = []
        for a, b in zip(*[sorted(glob.glob(os.path.join(D, 'tv_%s_%s_%s_*.png' % (tr, cls, k)))) for k in ('old', 'new')]):
            im = row([Image.open(a), Image.open(b)], 420); d = ImageDraw.Draw(im); d.text((8, 6), 'OLD keys', fill=(255, 240, 200), font=font(20)); d.text((im.width // 2 + 8, 6), 'NEW recorded', fill=(255, 240, 200), font=font(20)); fr.append(im)
        fr[0].save(sys.argv[3], save_all=True, append_images=fr[1:], duration=33, loop=0, quality=72, method=4); print(sys.argv[3], len(fr), 'frames', os.path.getsize(sys.argv[3]) // 1024, 'KB')
    elif mode == 'fvideo':   # fight.js video's frames
        fr = []
        for a, b in zip(*[sorted(glob.glob(os.path.join(D, 'ff_%s_*.jpg' % k))) for k in ('old', 'new')]):
            im = row([Image.open(a), Image.open(b)], 420); d = ImageDraw.Draw(im); d.text((8, 6), 'BEFORE', fill=(255, 240, 200), font=font(20)); d.text((im.width // 2 + 8, 6), 'AFTER', fill=(255, 240, 200), font=font(20)); fr.append(im)
        fr[0].save(sys.argv[3], save_all=True, append_images=fr[1:], duration=33, loop=0, quality=72, method=4); print(sys.argv[3], len(fr), 'frames', os.path.getsize(sys.argv[3]) // 1024, 'KB')
    elif mode == 'video':
        out = sys.argv[3]; cls = sys.argv[4] if len(sys.argv) > 4 else 'warden'; fr = []
        n = len(glob.glob(os.path.join(D, cls + '_old_*.png')))
        for i in range(n):
            a = Image.open(os.path.join(D, '%s_old_%03d.png' % (cls, i))); b = Image.open(os.path.join(D, '%s_new_%03d.png' % (cls, i)))
            im = row([a, b], 420); d = ImageDraw.Draw(im); d.text((8, 6), 'OLD', fill=(255, 240, 200), font=font(20)); d.text((im.width // 2 + 8, 6), 'NEW', fill=(255, 240, 200), font=font(20)); fr.append(im)
        fr[0].save(out, save_all=True, append_images=fr[1:], duration=33, loop=0, quality=72, method=4); print(out, n, 'frames', os.path.getsize(out) // 1024, 'KB')

if __name__ == '__main__': main()
