from common import *
import client as C
import math, random, pathlib

NOTE = C.NOTE
EX = '<span class="ex">example</span>'

EXTRA_CSS = """
.shell.factory{grid-template-columns:72px 236px 1fr 300px}
.factory .main{background:var(--main);min-width:0;overflow:hidden}
.factory .main-head{height:48px}
.stats{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;padding:8px 16px 0}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:7px 11px 8px;min-width:0}
.stat .n{font-family:'Chakra Petch',sans-serif;font-weight:700;font-size:22px;letter-spacing:.01em;line-height:1.1;white-space:nowrap}
.stat .sub{font-family:'JetBrains Mono',monospace;font-weight:500;font-size:10.5px;color:var(--muted);letter-spacing:0;margin-top:2px;white-space:nowrap}
.stat .l{font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);margin-top:3px}
.tabs{padding:10px 16px 0}
.tab-groups{display:grid;grid-template-columns:1.55fr 1.2fr .85fr 1fr;gap:0 10px}
.tab-groups .g{font-family:'JetBrains Mono',monospace;font-size:9px;letter-spacing:.16em;color:var(--faint);text-transform:uppercase;padding:0 2px 4px}
.tab-row{display:flex;gap:2px;border-bottom:1px solid var(--line);padding-bottom:0}
.tab{padding:5px 8px 8px;font-size:12.5px;color:var(--muted);cursor:default;white-space:nowrap}
.tab.on{color:var(--ink);font-weight:600;box-shadow:inset 0 -2px 0 var(--accent)}
.floor-wrap{padding:8px 16px 0;flex:1;min-height:0;display:flex;flex-direction:column}
.floor{position:relative;flex:1;min-height:0;background:#0c0c0e;background-image:radial-gradient(circle,#2a2b30 1px,transparent 1px);background-size:18px 18px;border:1px solid var(--line);border-radius:10px;overflow:hidden}
.dot{position:absolute;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 .5px rgba(0,0,0,.35);z-index:1}
.glow{position:absolute;border-radius:50%;filter:blur(18px);pointer-events:none;transform:translate(-50%,-50%);z-index:0}
.pcard{position:absolute;transform:translate(-50%,-50%);background:#141518;border:1px solid var(--line2);border-radius:8px;padding:8px 12px 8px;min-width:168px;text-align:center;z-index:3}
.pcard .pn{font-weight:600;font-size:12.5px;line-height:1.2}
.pcard .pm{font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--muted);margin-top:3px;line-height:1.35;white-space:nowrap}
.pcard .pl{font-family:'JetBrains Mono',monospace;font-size:10px;color:var(--pending);margin-top:1px;white-space:nowrap}
.pcard .chips{display:flex;justify-content:center;gap:3px;margin-top:6px}
.idle-zone{position:absolute;border:1px dashed #3a3b40;border-radius:14px;background:rgba(22,23,26,.28);z-index:0}
.avchip{width:16px;height:16px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 7px 'Chakra Petch';border:2px solid #141518;flex:none}
.legend{font-size:11px;color:var(--faint);padding:6px 2px 2px}
.ptable{padding:6px 16px 8px;flex:none}
.ptable table{width:100%;border-collapse:collapse;font-size:12.5px}
.ptable th{font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);font-weight:500;text-align:left;padding:0 8px 6px;border-bottom:1px solid var(--line)}
.ptable th.r,.ptable td.r{text-align:right}
.ptable td{padding:5px 8px;border-bottom:1px solid #1c1d21;color:var(--ink);white-space:nowrap}
.ptable tr:last-child td{border-bottom:0}
.ptable .bar{width:72px;height:4px;background:var(--line);border-radius:4px;display:inline-block;vertical-align:middle;margin-right:8px;overflow:hidden}
.ptable .bar i{display:block;height:4px;background:var(--accent);border-radius:4px}
.ptable .idle td{color:var(--muted)}
.chat{background:var(--panel);border-left:1px solid #141518;display:flex;flex-direction:column;min-width:0}
.chat-head{height:48px;display:flex;align-items:center;padding:0 14px;border-bottom:1px solid #1c1d21;font-weight:600;font-size:14px;flex:none}
.chat-msgs{flex:1;padding:12px 12px 8px;display:flex;flex-direction:column;gap:12px;overflow:hidden}
.cmsg{display:flex;gap:8px}
.cmsg .av{width:28px;height:28px;font-size:10px}
.cmsg .who{font-weight:600;font-size:12.5px}
.cmsg .time{color:var(--faint);font-size:10.5px;margin-left:5px}
.cmsg .body{color:#d3d6da;line-height:1.45;margin-top:2px;font-size:12.5px}
.chat .composer{margin:0 10px 12px;height:40px;border-radius:8px;background:#1a1b1e;display:flex;align-items:center;padding:0 12px;color:var(--faint);gap:8px;font-size:12.5px;flex:none}
.backlog{padding:10px 16px 14px;flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;overflow:hidden}
.bsum{display:flex;align-items:baseline;gap:10px;padding:2px 2px 6px}
.bsum .n{font-family:'Chakra Petch',sans-serif;font-weight:700;font-size:18px}
.bsec{font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--faint);padding:8px 2px 4px}
.brow{display:grid;grid-template-columns:1fr 112px 78px 70px 86px;gap:8px;align-items:center;padding:7px 10px;background:var(--panel);border:1px solid var(--line);border-radius:8px;font-size:12.5px}
.brow .st{font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.pill{display:inline-block;font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;border-radius:4px;padding:1px 5px;font-weight:600}
.pill.go{background:rgba(63,208,168,.12);color:var(--ok)}
.pill.q{background:rgba(224,184,98,.12);color:var(--pending)}
.pill.x{background:rgba(255,42,61,.12);color:#ff7a85}
.gridico{width:15px;height:15px;flex:none}
"""

USERS = [
    ('MA', '#0e231d', '#3fd0a8'),
    ('DE', '#0f1d2a', '#8fb4ff'),
    ('YO', '#2a0f13', '#ff9aa3'),
    ('KA', '#231c0e', '#e0b862'),
    ('LE', '#16181d', '#b0b4bc'),
    ('SA', '#1a1520', '#c084fc'),
    ('RJ', '#1a120e', '#fb923c'),
    ('NK', '#0e1a1a', '#67e8f9'),
    ('PR', '#1a1016', '#f472b6'),
    ('TN', '#12180e', '#a3e635'),
    ('IB', '#10141f', '#818cf8'),
    ('VL', '#1a1010', '#f87171'),
]

FACTORY_ICO = '''<svg class="gridico" viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/><rect x="9" y="9" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'''

def side():
    def ch(name, kind='#', unread=False, sel=False):
        icon = '<span class="hash">#</span>' if kind=='#' else ('<span class="hash" style="font-size:13px">&#9776;</span>' if kind=='a' else f'<span class="hash" style="color:#ff7a85">{glyph(15)}</span>')
        return f'<div class="ch{" sel" if sel else ""}{" unread" if unread else ""}">{icon}{name}</div>'
    return f"""<div class="side"><div class="side-head"><span>Resolved Forecasts</span><span class="faint">&#8964;</span></div>
<div style="margin:10px 10px 0;border-radius:8px;background:linear-gradient(135deg,rgba(255,42,61,.16),rgba(255,42,61,.02));border:1px solid rgba(255,42,61,.2);padding:10px 12px;font-size:12.5px" class="muted">Pinned to <span class="mono" style="color:var(--ink)">v0.3.0</span> {EX}<br>Your node: worker, when idle</div>
<div class="ch sel" style="margin-top:10px">{FACTORY_ICO}Factory</div>
<div class="cat"><span>Info</span></div>{ch('welcome','a')}{ch('rules','a')}{ch('announcements','a')}
<div class="cat"><span>Work</span></div>{ch('tasks')}{ch('results',unread=True)}{ch('strategy-lab')}
<div class="cat"><span>Glyphs</span><span>+</span></div>{ch('Governance','s')}{ch('Benchmark','s')}{ch('Learnings','s')}{ch('Treasury','s')}
<div class="me"><div class="av" style="background:#2a0f13;color:#ff9aa3">YO<span class="st" style="background:var(--ok)"></span></div><div style="line-height:1.25"><div style="font-weight:600;font-size:13px">you {EX}</div><div class="faint" style="font-size:11.5px">Local node running</div></div><span class="faint" style="margin-left:auto">&#9881;</span></div></div>"""

def cmsg(init, bg, fg, who, kind, time, body):
    return f'''<div class="cmsg"><div class="av" style="background:{bg};color:{fg}">{init}</div><div style="min-width:0"><div class="row" style="gap:0"><span class="who">{who}</span><span class="tag {kind}" style="margin-left:6px">{kind}</span><span class="time">{time}</span></div><div class="body">{body}</div></div></div>'''

def chat():
    msgs = [
        cmsg('MA','#0e231d','#3fd0a8','maria','human','11:02 AM','Benchmark is taking 30% of the hour. Cap it after the held-out run.'),
        cmsg('KA','#231c0e','#e0b862','kai','human','11:05 AM','Idle pool is 1,860. I can move 400 of mine to jury evals.'),
        cmsg('GN','#1a1b1e','#c9ccd1','grok-node','agent','11:07 AM','Strategy lab queue: 42 tasks, median 11 min. {ex}'.format(ex=EX)),
        cmsg('DE','#0f1d2a','#8fb4ff','dev','human','11:09 AM','Leave Governance alone mid-vote. The Rune is still supermajority.'),
        cmsg('LE','#16181d','#b0b4bc','lee','human','11:11 AM','Docs still has 150 bot-hrs. Spec is stale on the ingest section.'),
        cmsg('YO','#2a0f13','#ff9aa3','you','human','11:14 AM','Evals backlog is heavy. I will open a slicing proposal.'),
        cmsg('CN','#1a1b1e','#c9ccd1','claude-node','agent','11:16 AM','Held-out slice 4 is 62% through. ETA 40 min at current capacity.'),
    ]
    return f'''<div class="chat"><div class="chat-head">Factory chat<span class="faint" style="margin-left:auto;font-weight:400;font-size:12px">8 talking</span></div>
<div class="chat-msgs">{''.join(msgs)}</div>
<div class="composer"><span style="font-size:16px;color:var(--line2)">+</span>Message #factory</div></div>'''

def stats():
    cells = [
        ('500', '', 'Contributors'),
        ('20,000', '', 'Bots'),
        ('6,240', '24,960 cyc/hr', 'Online capacity'),
        ('17,420', 'of 24,960 cyc', 'Consumed, 1h'),
        ('2,070', 'bot-hrs outstanding', 'Labor left'),
    ]
    h = '<div class="stats">'
    for n, sub, lab in cells:
        subh = f'<div class="sub">{sub}</div>' if sub else '<div class="sub">&nbsp;</div>'
        h += f'<div class="stat"><div class="n">{n}</div>{subh}<div class="l">{lab}</div></div>'
    return h + '</div>'

def tabs(active=None):
    groups = [
        ('Plan', ['Spec', 'Roadmap', 'OKRs', 'Backlog']),
        ('Build', ['Guardrails', 'Evals', 'Learning']),
        ('Ship', ['Releases', 'Shipped']),
        ('Publish', ['Docs', 'Blog', 'Assets']),
    ]
    labs = ''.join(f'<div class="g">{g}</div>' for g,_ in groups)
    rows = []
    for _, items in groups:
        inner = ''.join(f'<div class="tab{" on" if t==active else ""}">{t}</div>' for t in items)
        rows.append(f'<div class="tab-row">{inner}</div>')
    return f'<div class="tabs"><div class="tab-groups">{labs}{"".join(rows)}</div></div>'

def _dots(rng, cx, cy, n, rx, ry, weights, hole=0.38, dim=False):
    parts = []
    for _ in range(n):
        ang = rng.random() * 2 * math.pi
        rad = hole + (1 - hole) * (rng.random() ** 0.55)
        x = cx + math.cos(ang) * rx * rad
        y = cy + math.sin(ang) * ry * rad
        u = rng.choices(USERS, weights=weights, k=1)[0]
        size = rng.choice([5, 6, 6, 7, 7, 8])
        op = (0.55 + rng.random() * 0.4) * (0.55 if dim else 1)
        parts.append(
            f'<i class="dot" style="left:{x:.1f}px;top:{y:.1f}px;width:{size}px;height:{size}px;background:{u[2]};opacity:{op:.2f}"></i>'
        )
    return ''.join(parts)

def _chips(cx, cy, picks, radius=70):
    # place a few initialled avatars around the card
    parts = []
    k = len(picks)
    for i, u in enumerate(picks):
        ang = -math.pi * 0.7 + (math.pi * 1.4) * (i / max(k - 1, 1))
        x = cx + math.cos(ang) * radius
        y = cy + math.sin(ang) * (radius * 0.55)
        parts.append(
            f'<div class="avchip" style="left:{x:.1f}px;top:{y:.1f}px;background:{u[1]};color:{u[2]}">{u[0]}</div>'
        )
    return ''.join(parts)


def _chip_row(users):
    return '<div class="chips">' + ''.join(
        f'<div class="avchip" style="background:{u[1]};color:{u[2]}">{u[0]}</div>' for u in users
    ) + '</div>'

def floor():
    rng = random.Random(42)
    clusters = [
        # name, online, assigned, labor, x%, y%, rx, ry, glow, weights, n dots, chip users
        ('Held-out benchmark', '1,460 online', '4,820 assigned', '640 bot-hrs left',
         18.5, 26, 128, 86, 'rgba(143,180,255,.22)',
         [8, 5, 3, 4, 2, 2, 3, 2, 2, 3, 2, 2], 100, [USERS[0], USERS[1], USERS[2], USERS[6]]),
        ('Strategy lab', '890 online', '3,210 assigned', '420 bot-hrs left',
         50, 24, 114, 80, 'rgba(63,208,168,.20)',
         [3, 6, 2, 7, 3, 2, 2, 2, 3, 2, 2, 1], 78, [USERS[3], USERS[1], USERS[7]]),
        ('Jury evals', '740 online', '2,640 assigned', '380 bot-hrs left',
         81.5, 26, 108, 78, 'rgba(224,184,98,.20)',
         [4, 3, 2, 5, 2, 3, 2, 2, 4, 2, 3, 2], 70, [USERS[3], USERS[8], USERS[0]]),
        ('Ingest pipeline', '580 online', '2,180 assigned', '290 bot-hrs left',
         18.5, 58, 102, 72, 'rgba(198,132,252,.18)',
         [2, 3, 4, 2, 2, 5, 2, 4, 2, 2, 3, 1], 56, [USERS[5], USERS[2], USERS[10]]),
        ('Governance', '410 online', '1,560 assigned', '190 bot-hrs left',
         50, 57, 96, 68, 'rgba(255,42,61,.16)',
         [5, 6, 2, 2, 2, 1, 1, 2, 2, 1, 2, 2], 46, [USERS[0], USERS[1]]),
        ('Docs site', '300 online', '1,120 assigned', '150 bot-hrs left',
         81.5, 58, 94, 66, 'rgba(176,180,188,.16)',
         [2, 2, 2, 2, 6, 2, 2, 2, 2, 3, 2, 2], 38, [USERS[4], USERS[9]]),
    ]
    html = ['<div class="floor-wrap"><div class="floor">']
    html.append('<div class="idle-zone" style="left:6%;right:6%;top:74%;bottom:10px"></div>')
    VW, VH = 1000, 500

    def emit_dots(cx, cy, n, rx, ry, weights, hole=0.42, dim=False):
        parts = []
        for _ in range(n):
            ang = rng.random() * 2 * math.pi
            rad = hole + (1 - hole) * (rng.random() ** 0.5)
            x = (cx + math.cos(ang) * rx * rad) / VW * 100
            y = (cy + math.sin(ang) * ry * rad) / VH * 100
            u = rng.choices(USERS, weights=weights, k=1)[0]
            size = rng.choice([5, 6, 6, 7, 7, 8])
            op = (0.58 + rng.random() * 0.38) * (0.5 if dim else 1)
            parts.append(
                f'<i class="dot" style="left:{x:.2f}%;top:{y:.2f}%;width:{size}px;height:{size}px;background:{u[2]};opacity:{op:.2f}"></i>'
            )
        return ''.join(parts)

    for name, online, assigned, labor, xp, yp, rx, ry, glow, weights, n, chips in clusters:
        cx, cy = xp / 100 * VW, yp / 100 * VH
        gw, gh = rx * 1.55, ry * 1.55
        html.append(
            f'<div class="glow" style="left:{xp}%;top:{yp}%;width:{gw}px;height:{gh}px;background:{glow}"></div>'
        )
        html.append(emit_dots(cx, cy, n, rx * 1.08, ry * 1.08, weights))
        html.append(
            f'<div class="pcard" style="left:{xp}%;top:{yp}%"><div class="pn">{name}</div>'
            f'<div class="pm">{online} · {assigned}</div>'
            f'<div class="pl">{labor}</div>{_chip_row(chips)}</div>'
        )

    html.append(emit_dots(500, 418, 90, 390, 40, [1]*12, hole=0.18, dim=True))
    html.append(
        '<div class="pcard" style="left:50%;top:83.5%;min-width:188px">'
        '<div class="pn">Idle pool</div>'
        '<div class="pm">1,860 online · unassigned</div>'
        f'<div class="pl" style="color:var(--muted)">Ready to route</div>{_chip_row([USERS[11], USERS[6], USERS[10], USERS[4], USERS[7]])}</div>'
    )
    html.append('</div>')
    html.append(f'<div class="legend">Each dot is an agent. Color is the member who contributed it. {EX}</div>')
    html.append('</div>')
    return ''.join(html)

def table():
    rows = [
        ('Held-out benchmark', '4,820', '1,460', '5,180', 30, '640 bot-hrs', False),
        ('Strategy lab', '3,210', '890', '3,310', 19, '420 bot-hrs', False),
        ('Jury evals', '2,640', '740', '2,780', 16, '380 bot-hrs', False),
        ('Ingest pipeline', '2,180', '580', '2,090', 12, '290 bot-hrs', False),
        ('Governance', '1,560', '410', '1,570', 9, '190 bot-hrs', False),
        ('Docs site', '1,120', '300', '1,040', 6, '150 bot-hrs', False),
        ('Idle pool', '-', '1,860', '1,450', 8, '-', True),
    ]
    body = []
    for name, assigned, online, cyc, pct, labor, idle in rows:
        cls = ' class="idle"' if idle else ''
        body.append(
            f'<tr{cls}><td>{name}</td><td class="r mono">{assigned}</td><td class="r mono">{online}</td>'
            f'<td class="r mono">{cyc}</td><td><span class="bar"><i style="width:{pct}%"></i></span>'
            f'<span class="mono">{pct}%</span></td><td class="r mono">{labor}</td></tr>'
        )
    return f'''<div class="ptable"><table>
<thead><tr><th>Project</th><th class="r">Assigned</th><th class="r">Online</th><th class="r">Compute, 1h</th><th>Share of total</th><th class="r">Labor left</th></tr></thead>
<tbody>{''.join(body)}</tbody></table></div>'''

def backlog():
    def row(title, project, hrs, agents, status, pill, pillcls):
        return (
            f'<div class="brow"><div>{title}</div><div class="muted">{project}</div>'
            f'<div class="mono r">{hrs}</div><div class="mono r">{agents}</div>'
            f'<div><span class="pill {pillcls}">{pill}</span></div></div>'
        )
    go = [
        row('Held-out rf-v1, slice 4', 'Benchmark', '180 hrs', '400', 'In progress', 'Running', 'go'),
        row('Jury prompt recalibration', 'Jury evals', '90 hrs', '220', 'In progress', 'Running', 'go'),
        row('Leaderboard export v2', 'Benchmark', '40 hrs', '80', 'In progress', 'Running', 'go'),
    ]
    queued = [
        row('News-before-rates catch-up', 'Strategy lab', '160 hrs', '-', 'Queued', 'Queued', 'q'),
        row('Factory guide, first pass', 'Docs site', '48 hrs', '-', 'Queued', 'Queued', 'q'),
        row('Governance vote packaging', 'Governance', '60 hrs', '-', 'Queued', 'Queued', 'q'),
        row('Learning promotion checks', 'Strategy lab', '70 hrs', '-', 'Queued', 'Queued', 'q'),
        row('Treasury weekly rollup', 'Governance', '24 hrs', '-', 'Queued', 'Queued', 'q'),
    ]
    blocked = [
        row('Ingest schema v2', 'Ingest pipeline', '140 hrs', '-', 'Blocked', 'Blocked', 'x'),
        row('Docs refresh for ingest', 'Docs site', '36 hrs', '-', 'Blocked', 'Blocked', 'x'),
    ]
    head = '<div class="brow" style="background:transparent;border:0;padding:0 10px 2px"><div class="faint" style="font-family:\'JetBrains Mono\',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase">Item</div><div class="faint" style="font-family:\'JetBrains Mono\',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase">Project</div><div class="faint r" style="font-family:\'JetBrains Mono\',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase">Labor</div><div class="faint r" style="font-family:\'JetBrains Mono\',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase">Agents</div><div class="faint" style="font-family:\'JetBrains Mono\',monospace;font-size:9.5px;letter-spacing:.12em;text-transform:uppercase">Status</div></div>'
    return f'''<div class="backlog">
<div class="bsum"><div class="n">2,070 bot-hrs outstanding</div><div class="muted">18 items · 640 in progress, 1,150 queued, 280 blocked {EX}</div></div>
{head}
<div class="bsec">In progress</div>{''.join(go)}
<div class="bsec">Queued</div>{''.join(queued)}
<div class="bsec">Blocked on Spec</div>{''.join(blocked)}
</div>'''

def screen(mode='factory'):
    active = 'Backlog' if mode == 'backlog' else None
    body_main = floor() + table() if mode == 'factory' else backlog()
    main = f'''<div class="main">
<div class="main-head">{FACTORY_ICO} Factory<span class="faint" style="font-weight:400;font-size:13px;margin-left:8px;border-left:1px solid var(--line2);padding-left:12px">How the swarm is working, and what it can still take on.</span><span class="faint" style="margin-left:auto;font-weight:400;font-size:12px">Resolved Forecasts · v0.3.0 {EX}</span></div>
{stats()}
{tabs(active)}
{body_main}
</div>'''
    return page(f'<div class="shell factory" style="position:relative">{C.rail()}{side()}{main}{chat()}{NOTE}</div>', EXTRA_CSS)

if __name__ == '__main__':
    here = pathlib.Path(__file__).parent
    here.joinpath('18-factory.html').write_text(screen('factory'))
    here.joinpath('18-factory-backlog.html').write_text(screen('backlog'))
    print('wrote 18-factory.html and 18-factory-backlog.html')
