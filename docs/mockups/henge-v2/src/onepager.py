from common import *
import pathlib
CSS2 = """
body{width:1600px;height:900px;overflow:hidden}
.wrap{position:relative;width:1600px;height:900px;padding:64px 72px;background:radial-gradient(ellipse 900px 520px at 78% -10%,rgba(225,29,46,.22),transparent 60%),var(--page)}
.top{display:flex;align-items:center;gap:18px}
.brand{font-family:'Chakra Petch';font-weight:700;font-size:22px;letter-spacing:.18em}
h1{font-size:82px;line-height:1.02;margin-top:40px;max-width:1300px}
h1 em{font-style:normal;color:var(--accent)}
.sub{font-size:24px;color:var(--muted);margin-top:16px;font-family:'Chakra Petch';font-weight:600;letter-spacing:.02em}
.sub b{color:var(--ink)}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:48px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:20px 20px 22px;min-height:270px}
.card .k{font-family:'JetBrains Mono';font-size:12px;letter-spacing:.18em;color:#ff7a85;text-transform:uppercase}
.card h3{font-size:27px;margin-top:10px;line-height:1.15}
.card p{color:#c9ccd1;font-size:18px;line-height:1.5;margin-top:10px}
.bar{position:absolute;left:72px;right:72px;bottom:52px;display:flex;align-items:center;gap:18px;border:1px solid rgba(255,42,61,.45);background:#140709;border-radius:12px;padding:16px 22px}
.bar .t{font-size:20px;font-weight:600}
.bar .t code{font-family:'JetBrains Mono';color:var(--accent);font-size:19px}
.url{margin-left:auto;font-family:'JetBrains Mono';font-size:19px;color:var(--ink)}
"""
cards = [
 ('01 // Sovereign AI','Your models. Your keys.','Run open models locally or bring your own API key. Keys never leave your machine.'),
 ('02 // Pinned repo','One shared repo, first-class.','Release, tags, branches and history at the top of every Henge. Signed and replicated.'),
 ('03 // Assets + compute','Art and horsepower, pooled.','Signed art with license and provenance. Hundreds of people, thousands of bots, one Factory floor.'),
 ('04 // Self-governed','Rules you write and vote on.','Code of conduct, decisions and payouts live in the .henge file. The community amends it.'),
]
cs = ''.join(f'<div class="card"><div class="k">{k}</div><h3>{h}</h3><p>{p}</p></div>' for k,h,p in cards)
html = page(f"""<div class="wrap"><div class="top">{mark(46,'filter:drop-shadow(0 0 18px rgba(255,42,61,.45))')}<span class="brand">HENGE</span></div>
<h1>Henge: <em>collective collaboration</em> for swarms.</h1>
<div class="sub"><b>Fork it.</b> Customize it. Use it. An open-source starter kit for game modders and any crew building together with their bots.</div>
<div class="grid">{cs}</div>
<div class="bar"><div class="t"><code>.henge</code> links are how people build and publish swarms.</div><div class="url">github.com/Verafyai/henge</div></div></div>""", CSS2)
(pathlib.Path(__file__).parent/'henge-x-onepager.html').write_text(html)
