"""Builds js/template-layout.js: where each value goes on the official blank PDF forms.

The PDF export prints the report on top of the blank forms in templates/ (the paper sheets,
unchanged). This script reads the forms and records, in mm from the top-left corner of the page:
header fields, checkboxes, the result box and flight n° line of each row, the position of every
option to circle, and the footer boxes.

Run it again whenever a template PDF changes (new revision), then check a test export:

    pip install pdfminer.six
    python tools/template-layout.py

Option labels below must match the text printed on the forms (e.g. the forms print the
15°-45° option of row 14 as "45°", so "15°/ 45°" is circled for it).
"""
import json
import os
import sys

from pdfminer.high_level import extract_pages
from pdfminer.layout import LTChar, LTCurve, LTLine, LTRect, LTTextLine

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES = {
    'solo': 'templates/91_10_PG_Intermediate_report_Pilot_rev17_U.pdf',
    'tandem': 'templates/91_11_PG_Intermediate_report_Tandem_rev17_U.pdf',
}
MM = 25.4 / 72

# The 28 rows of both forms, top to bottom (the tandem form shows the accelerated rows greyed out).
ROW_IDS = [
    't01_inflation', 't02_landing', 't03_speeds', 't04_control_movement', 't05_pitch_exit_acc',
    't06_pitch_control_acc', 't07_roll_stability', 't08_gentle_spirals', 't09_spiral_dive',
    't10_unacc_collapse', 't10_sym_front', 't10_sym_front_acc', 't11_deep_stall', 't12_high_aoa',
    't13_full_stall', 't14_small_asym', 't14_small_asym_acc', 't14_large_asym', 't14_large_asym_acc',
    't15_directional_asym', 't16_trim_spin', 't17_low_speed_spin', 't18_spin_recovery',
    't19_b_line_stall', 't20_big_ears', 't21_big_ears_acc', 't22_alt_directional', 't23_other_procedure',
]

# Options: (group id, value, printed text). 'circle' = circled on the form; 'check' = the box after the text.
RDA35 = [('obs', 'rocking', 'Rocking'), ('obs', 'dive', 'Dive'), ('obs', 'action', 'Action'), ('obs', '3_5_sec', '3-5 sec')]
ASYM = [('course', 'lt90', '<90°'), ('course', '90_180', '90°-180°'), ('course', 'gt180', '>180°'),
        # the forms print the 15°-45° option as just "45°": circle "15°/ 45°" (from the 15° of "<15°") so it reads 15°-45°
        ('dive', 'lt15', '<15°'), ('dive', '15_45', '15°/ 45°', 'overlap'), ('dive', 'gt45', '>45°'),
        ('obs', 'action', 'Action'), ('obs', 'opp_col', 'Opp col')]
BIG_EARS = {'check': [('type', 'dedicated', 'Dedicated'), ('type', 'classic', 'Classic')],
            'circle': [('obs', 'stability', 'Stability'), ('obs', 'action', 'Action'), ('obs', '3_5_sec', '3-5 sec')]}
ROW_OPTIONS = {
    't01_inflation': {'circle': [('behaviour', 'smooth_easy', 'smooth-easy'), ('behaviour', 'need_pilot_action', 'need pilot action'), ('behaviour', 'overshoots', 'overshoots')]},
    't03_speeds': {'circle': [('range', 'lt25', '<25'), ('range', '25_30', '25-30'), ('range', 'gt30', '>30 km/h')]},
    't09_spiral_dive': {'circle': [('reaction', 'no_immediate_reaction', 'No immed. react.'), ('turns', 'lt720', '<720°'), ('turns', '720_1080', '720°-1080°'), ('turns', '1080_1440', '1080°-1440°')]},
    't10_unacc_collapse': {'circle': RDA35},
    't10_sym_front': {'circle': RDA35},
    't10_sym_front_acc': {'circle': RDA35},
    't11_deep_stall': {'circle': RDA35[1:]},
    't13_full_stall': {'circle': RDA35[:2]},
    't14_small_asym': {'circle': ASYM},
    't14_small_asym_acc': {'circle': ASYM},
    't14_large_asym': {'circle': ASYM},
    't14_large_asym_acc': {'circle': ASYM},
    't18_spin_recovery': {'circle': [('rotation', 'lt90', '<90°'), ('rotation', '90_180', '90°-180°'), ('rotation', '180_360', '180°-360°')]},
    't20_big_ears': BIG_EARS,
    't21_big_ears_acc': BIG_EARS,
    't23_other_procedure': {'check': [('answer', 'yes', 'Yes'), ('answer', 'no', 'No')]},
}
ROW_FIELDS = {'t03_speeds': ['v_min', 'v_trim', 'v_max'], 't04_control_movement': ['travel_cm']}
HEADER_FIELDS = [('place', 'Place:'), ('pilot', 'Pilot:'), ('totalWeight', 'Total weight in flight:'), ('date', 'Date:'),
                 ('glider', 'Glider:'), ('trimmers', 'Trimmers:'), ('harness', 'Harness:'), ('distKara', 'Dist btwn kara:'),
                 ('distSeat', 'Dist btwn seat:'), ('spreaderLength', 'Length of spreaders (rigid only):')]
HEADER_CHECKS = {'weightConfig': [('min', 'Min'), ('mid', 'Mid'), ('max', 'Max')],
                 'trimmers': [('close', 'Close'), ('open', 'Open')],
                 'spreaderType': [('na', 'N/A'), ('soft', 'Soft'), ('rigid', 'Rigid')]}
DOTS = '….'


def r2(v):
    return round(v, 2)


def walk(o):
    yield o
    if hasattr(o, '__iter__'):
        for c in o:
            yield from walk(c)


class Page:
    def __init__(self, path):
        page = next(extract_pages(path))
        H = page.height
        self.w, self.h = r2(page.width * MM), r2(H * MM)
        self.lines, self.curves, self.hlines = [], [], []
        for o in walk(page):
            if isinstance(o, LTTextLine):
                chars = [dict(t=c.get_text(), font=c.fontname, x0=c.x0 * MM, x1=c.x1 * MM, top=(H - c.y1) * MM,
                              bot=(H - c.y0) * MM, base=(H - c.matrix[5]) * MM, size=c.size)
                         for c in o if isinstance(c, LTChar)]
                if chars:
                    self.lines.append(chars)
            elif isinstance(o, LTCurve) and not isinstance(o, (LTRect, LTLine)) and o.stroke:
                self.curves.append(dict(x0=o.x0 * MM, x1=o.x1 * MM, top=(H - o.y1) * MM, bot=(H - o.y0) * MM))
            elif isinstance(o, LTLine) and o.stroke and abs(o.y0 - o.y1) < 0.5:
                self.hlines.append(dict(x0=o.x0 * MM, x1=o.x1 * MM, y=(H - o.y0) * MM))

    def line_with(self, label):
        found = [ln for ln in self.lines if label in ''.join(c['t'] for c in ln)]
        if not found:
            raise SystemExit(f'label not found on the form: {label!r}')
        return found[0]


def find(chars, text, start=0):
    """Index of text in the char list, searching from start."""
    s = ''.join(c['t'] for c in chars)
    i = s.find(text, start)
    if i < 0:
        raise SystemExit(f'text not found: {text!r} in {s!r}')
    return i


def span(chars, i, n):
    cs = chars[i:i + n]
    return dict(x0=r2(cs[0]['x0']), x1=r2(cs[-1]['x1']), base=r2(cs[0]['base']), size=r2(cs[0]['size']))


def checkbox_after(chars, i):
    """The checkbox glyph (OpenSymbol) that follows position i."""
    for c in chars[i:]:
        if 'OpenSymbol' in c['font']:
            return dict(x0=r2(c['x0']), x1=r2(c['x1']), base=r2(c['base']), size=r2(c['size']))
    raise SystemExit('checkbox not found after ' + ''.join(c['t'] for c in chars[i:i + 20]))


def dot_runs(chars, start=0, end=None):
    """Runs of dotted leaders (… and .) of at least 2 chars, as fill-in fields."""
    runs, cur = [], []
    for c in chars[start:end]:
        if c['t'] in DOTS:
            cur.append(c)
        else:
            if len(cur) >= 2:
                runs.append(cur)
            cur = []
    if len(cur) >= 2:
        runs.append(cur)
    return [dict(x0=r2(r[0]['x0']), x1=r2(r[-1]['x1']), base=r2(r[0]['base'])) for r in runs]


def box(c):
    return dict(x0=r2(c['x0']), y0=r2(c['top']), x1=r2(c['x1']), y1=r2(c['bot']))


def layout(path):
    p = Page(path)
    out = dict(page=dict(w=p.w, h=p.h), header=dict(fields={}, checks={}), rows={}, footer={})

    # ---- header ----
    head_lines = [ln for ln in p.lines if ln[0]['top'] < 54 and ln[0]['top'] > 31]
    for fid, label in HEADER_FIELDS:
        for ln in head_lines:
            s = ''.join(c['t'] for c in ln)
            if label in s:
                i = s.find(label) + len(label)
                runs = dot_runs(ln, i)
                nxt = s[i:].lstrip()
                if runs and not nxt.startswith('['):
                    out['header']['fields'][fid] = runs[0]
    for gid, opts in HEADER_CHECKS.items():
        for ln in head_lines:
            s = ''.join(c['t'] for c in ln)
            if all(s.find(t) >= 0 for _, t in opts[:1]) and any('OpenSymbol' in c['font'] for c in ln):
                if gid == 'weightConfig' and 'Min' not in s:
                    continue
                if gid == 'trimmers' and 'Close' not in s:
                    continue
                if gid == 'spreaderType' and 'N/A' not in s:
                    continue
                res, pos = {}, 0
                for v, t in opts:
                    if s.find(t, pos) < 0:
                        continue  # e.g. no "Mid" on the solo form
                    i = find(ln, t, pos)
                    res[v] = checkbox_after(ln, i + len(t))
                    pos = i + len(t)
                out['header']['checks'][gid] = res

    # ---- rows ----
    nums = []
    for ln in p.lines:
        s = ''.join(c['t'] for c in ln).strip()
        if s.isdigit() and ln[0]['x0'] < 12 and 50 < ln[0]['top'] < 240:
            nums.append(ln)
    nums.sort(key=lambda ln: ln[0]['top'])
    if len(nums) != len(ROW_IDS):
        raise SystemExit(f'expected {len(ROW_IDS)} rows, found {len(nums)}')
    for rid, ln in zip(ROW_IDS, nums):
        top, bot, base = ln[0]['top'], ln[0]['bot'], ln[0]['base']
        mid = (top + bot) / 2
        chars = sorted([c for l2 in p.lines for c in l2
                        if 12 < c['x0'] < 168 and abs((c['top'] + c['bot']) / 2 - mid) < 2.2], key=lambda c: c['x0'])
        row = dict(base=r2(base), top=r2(top - 1.3), bot=r2(bot + 1.3))
        res = [c for c in p.curves if 160 < c['x0'] < 176 and abs((c['top'] + c['bot']) / 2 - mid) < 2.5]
        if res:
            row['result'] = box(res[0])
        fl = [l2 for l2 in p.hlines if l2['x0'] > 185 and top - 1 < l2['y'] < bot + 3]
        if fl:
            row['flight'] = dict(x0=r2(fl[0]['x0']), x1=r2(fl[0]['x1']), y=r2(fl[0]['y']))
        spec = ROW_OPTIONS.get(rid, {}) if 'result' in row else {}  # greyed-out rows (tandem) have no box and no options
        for kind in ('circle', 'check'):
            if kind not in spec:
                continue
            pos, prev, res2 = 0, 0, {}
            for gid, v, t, *flags in spec[kind]:
                # 'overlap': the text may start inside the previous option's text
                i = find(chars, t, prev if 'overlap' in flags else pos)
                res2.setdefault(gid, {})[v] = span(chars, i, len(t)) if kind == 'circle' else checkbox_after(chars, i + len(t))
                prev, pos = i, i + len(t)
            row[kind] = res2
        if rid in ROW_FIELDS and 'result' in row:
            s = ''.join(c['t'] for c in chars)
            runs = dot_runs(chars, s.find('['))
            row['fields'] = dict(zip(ROW_FIELDS[rid], runs))
        out['rows'][rid] = row

    # ---- footer ----
    wide = sorted([l2 for l2 in p.hlines if 40 < l2['x0'] < 60 and l2['x1'] - l2['x0'] > 100], key=lambda l2: l2['y'])
    out['footer']['describe'] = dict(x0=r2(wide[0]['x0']), x1=r2(wide[0]['x1']), y=r2(wide[0]['y']))
    out['footer']['comments'] = dict(x0=r2(wide[1]['x0']), x1=r2(wide[1]['x1']), y=r2(wide[1]['y']))
    for gid, label in (('foldingLine', 'Folding line used:'), ('crossLine', 'Cross line used:')):
        ln = p.line_with(label)
        i = find(ln, 'Yes')
        j = find(ln, 'No', i)
        out['footer'][gid] = dict(yes=checkbox_after(ln, i + 3), no=checkbox_after(ln, j + 2))
    req = p.line_with('Result of manufacturer requirements:')
    rmid = (req[0]['top'] + req[0]['bot']) / 2
    boxes = sorted([c for c in p.curves if abs((c['top'] + c['bot']) / 2 - rmid) < 3], key=lambda c: c['x0'])
    out['footer']['manufacturerReq'] = box(boxes[0])
    out['footer']['finalResult'] = box(boxes[-1])
    try:
        sp = p.line_with('Speed system configuration in flight:')
        smid = (sp[0]['top'] + sp[0]['bot']) / 2
        sboxes = sorted([c for c in p.curves if abs((c['top'] + c['bot']) / 2 - smid) < 3.5 and c['x0'] > 80], key=lambda c: c['x0'])
        out['footer']['speedSystem'] = dict(zip(['cross', 'middle', 'touch', 'limiter'], [box(b) for b in sboxes]))
    except SystemExit:
        pass  # tandem: no speed system
    sig = [l2 for l2 in p.hlines if 60 < l2['x0'] < 80 and l2['x1'] - l2['x0'] > 60]
    out['footer']['signature'] = dict(x0=r2(sig[0]['x0']), x1=r2(sig[0]['x1']), y=r2(sig[0]['y']))
    pg = p.line_with('Page 1/1')
    i = find(pg, 'Page 1/1')
    out['footer']['pageNo'] = dict(span(pg, i, 8), top=r2(pg[i]['top']), bot=r2(pg[i]['bot']))
    return out


def main():
    result = {}
    for form, rel in TEMPLATES.items():
        lay = layout(os.path.join(ROOT, rel))
        lay['file'] = rel
        result[form] = lay
        print(form, len(lay['rows']), 'rows,', sum(len(r.get('circle', {})) for r in lay['rows'].values()), 'circled groups')
    js = ('// Generated by tools/template-layout.py from the blank forms in templates/. Do not edit by hand.\n'
          '// Positions in mm from the top-left of the page; base = text baseline.\n'
          'export const TEMPLATE_LAYOUT = ' + json.dumps(result, ensure_ascii=False, indent=1) + ';\n')
    with open(os.path.join(ROOT, 'js', 'template-layout.js'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(js)
    print('wrote js/template-layout.js')


if __name__ == '__main__':
    sys.exit(main())
