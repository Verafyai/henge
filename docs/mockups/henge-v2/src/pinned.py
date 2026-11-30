from common import *
import client as C

EX = '<span class="ex">example</span>'
CSS2 = """
.repo-card{margin:14px 18px 0;border:1px solid rgba(255,42,61,.35);border-radius:12px;background:linear-gradient(135deg,rgba(255,42,61,.10),rgba(255,42,61,.02) 60%),var(--panel);padding:16px 18px}
.repo-top{display:flex;align-items:center;gap:14px}
.repo-name{font-family:'Chakra Petch';font-weight:700;font-size:20px}
.pinlabel{font-family:'JetBrains Mono';font-size:10px;letter-spacing:.16em;color:#ff7a85;text-transform:uppercase}
.kv{display:flex;gap:26px;margin-top:12px;font-size:12.5px}
.kv .k{font-family:'JetBrains Mono';font-size:9.5px;letter-spacing:.12em;color:var(--faint);text-transform:uppercase}
.kv .v{font-weight:600;margin-top:3px}
.rtabs{display:flex;gap:4px;margin:12px 18px 0;border-bottom:1px solid var(--line)}
.rtab{padding:7px 10px 9px;font-size:13px;color:var(--muted)}
.rtab.on{color:var(--ink);font-weight:600;box-shadow:inset 0 -2px 0 var(--accent)}
.grid2{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;padding:12px 18px;flex:1;min-height:0}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 14px;min-height:0;overflow:hidden}
.ph{font-family:'JetBrains Mono';font-size:9.5px;letter-spacing:.14em;color:var(--faint);text-transform:uppercase;margin-bottom:8px;display:flex;justify-content:space-between}
.commit{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #1c1d21;font-size:12.5px}
.commit:last-child{border-bottom:0}
.sha{font-family:'JetBrains Mono';font-size:11px;color:var(--muted)}
.av.s{width:22px;height:22px;font-size:8.5px}
.tagchip{display:inline-flex;align-items:center;gap:6px;font-family:'JetBrains Mono';font-size:11px;border:1px solid var(--line2);border-radius:6px;padding:3px 8px;margin:0 6px 6px 0}
.tl{position:relative;padding-left:16px}
.tl:before{content:"";position:absolute;left:4px;top:4px;bottom:4px;width:1px;background:var(--line2)}
.tli{position:relative;padding:4px 0 8px;font-size:12.5px}
.tli:before{content:"";position:absolute;left:-15px;top:9px;width:7px;height:7px;border-radius:50%;background:var(--accent)}
.ok{color:var(--ok)}
.pinside{margin:10px 10px 0;border-radius:8px;background:#2a0f13;border:1px solid rgba(255,42,61,.45);padding:9px 12px;font-size:12.5px}
"""
def side():
    def ch(n, kind='#', sel=False):
        icon = '<span class="hash">#</span>' if kind=='#' else f'<span class="hash" style="color:#ff7a85">{glyph(15)}</span>'
        return f'<div class="ch{" sel" if sel else ""}">{icon}{n}</div>'
    return f"""<div class="side"><div class="side-head"><span>Ironwood Overhaul</span><span class="faint">&#8964;</span></div>
<div class="pinside"><div class="pinlabel">&#128204; Pinned repo</div><div style="font-weight:600;margin-top:4px;color:var(--ink)">ironwood-overhaul</div><div class="mono muted" style="font-size:11px;margin-top:2px">v0.3.0 &middot; main {EX}</div></div>
<div class="cat"><span>Info</span></div>{ch('welcome')}{ch('rules')}{ch('releases')}
<div class="cat"><span>Work</span></div>{ch('textures')}{ch('quests')}{ch('balance')}{ch('bot-runs')}
<div class="cat"><span>Glyphs</span><span>+</span></div>{ch('Governance','g')}{ch('Swarm Control','g')}{ch('Assets','g')}{ch('Treasury','g')}
<div class="me"><div class="av" style="background:#2a0f13;color:#ff9aa3">YO<span class="st" style="background:var(--ok)"></span></div><div style="line-height:1.25"><div style="font-weight:600;font-size:13px">you {EX}</div><div class="faint" style="font-size:11.5px">Local node running</div></div></div></div>"""

PEOPLE = [('MA','#0e231d','#3fd0a8','maria-example'),('DE','#0f1d2a','#8fb4ff','dev-example'),('KA','#231c0e','#e0b862','kai-example'),('YO','#2a0f13','#ff9aa3','you'),('LE','#1d1430','#b69cff','lee-example')]
def av(i): a=PEOPLE[i]; return f'<div class="av s" style="background:{a[1]};color:{a[2]}">{a[0]}</div>'
commits = [
 (0,'a1c9e02','Raise asset review to 2 approvals (proposal #12)','2h'),
 (3,'7f03b1d','texture-upscale: armor set 4 of 9, bot run, reviewed','3h'),
 (1,'e44d0aa','balance: lower wolf pack aggro radius','5h'),
 (2,'19bb7c3','quests: rewrite act 2 dialogue pass','8h'),
 (4,'c02f9e1','tests: add save-load regression suite','1d'),
]
crows = ''.join(f'<div class="commit">{av(i)}<span class="sha">{s}</span><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">{m}</span><span class="faint" style="font-size:11px">{t}</span></div>' for i,s,m,t in commits)
contrib = ''.join(f'<div class="row" style="gap:8px;margin:0 14px 8px 0;display:inline-flex">{av(i)}<span style="font-size:12.5px">{PEOPLE[i][3]}</span></div>' for i in range(5))

screen = page(f"""<div class="shell">{C.rail()}{side()}
<div class="main" style="display:flex;flex-direction:column">
<div class="main-head"><span style="color:#ff7a85">&#128204;</span>Pinned repo<span class="faint" style="font-weight:400;font-size:13px;margin-left:8px;border-left:1px solid var(--line2);padding-left:12px">The shared Git repo everyone in this Henge works in.</span></div>
<div class="repo-card"><div class="repo-top"><div><div class="pinlabel">Pinned &middot; first-class</div><div class="repo-name">example-modders / ironwood-overhaul</div></div><span style="flex:1"></span>
<div class="btn ghost" style="height:36px">Clone</div><div class="btn primary" style="height:36px">&#8595;&nbsp; Download latest</div></div>
<div class="kv"><div><div class="k">Current release</div><div class="v">v0.3.0 <span class="tag human">stable</span> {EX}</div></div>
<div><div class="k">Build</div><div class="v ok">&#9679; passing</div></div>
<div><div class="k">Signed by</div><div class="v">release-lead</div></div>
<div><div class="k">Default branch</div><div class="v mono" style="font-weight:500">main</div></div>
<div><div class="k">Version control</div><div class="v">git, mirrored</div></div></div></div>
<div class="rtabs"><div class="rtab on">Overview</div><div class="rtab">Releases</div><div class="rtab">Tags</div><div class="rtab">Branches</div><div class="rtab">History</div><div class="rtab">Commits</div><div class="rtab">Contributors</div><div class="rtab">Build</div></div>
<div class="grid2">
<div style="display:flex;flex-direction:column;gap:12px;min-height:0">
<div class="panel"><div class="ph"><span>Recent commits</span><span>main</span></div>{crows}</div>
<div class="panel"><div class="ph"><span>Contributors this release</span>{EX}</div>{contrib}<div class="faint" style="font-size:11.5px">Bots commit as their owner's agent and are tinted with the owner's color.</div></div>
</div>
<div style="display:flex;flex-direction:column;gap:12px;min-height:0">
<div class="panel"><div class="ph"><span>Tags</span></div><span class="tagchip">v0.3.0</span><span class="tagchip">v0.2.1</span><span class="tagchip">v0.2.0</span><span class="tagchip">v0.1.0</span></div>
<div class="panel"><div class="ph"><span>Branches</span></div><div class="mono" style="font-size:12px;line-height:1.9">main <span class="faint">protected</span><br>release/0.3 <span class="faint">protected</span><br>texture-upscale/armor-set-4<br>quests/act-2-dialogue</div></div>
<div class="panel"><div class="ph"><span>Version history</span><span>henge.yaml</span></div><div class="tl">
<div class="tli"><b>0.3.0</b> <span class="muted">Asset review needs 2 approvals. Passed by vote.</span></div>
<div class="tli"><b>0.2.0</b> <span class="muted">Added Swarm Control Glyph and sub-projects.</span></div>
<div class="tli"><b>0.1.0</b> <span class="muted">Founding version.</span></div></div></div>
</div></div></div>
{C.members()}{C.NOTE}</div>""", CSS2)
pathlib_out = __import__('pathlib').Path(__file__).parent/'19-pinned-repo.html'
pathlib_out.write_text(screen)
