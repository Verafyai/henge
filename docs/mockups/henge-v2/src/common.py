import pathlib, re
here = pathlib.Path(__file__).parent
_mark = (here/'henge-mark.svg').read_text()
def mark(h, extra=''):
    return re.sub(r'<svg ', f'<svg class="mark" style="height:{h}px;width:auto;{extra}" ', _mark, count=1)
GLYPH = '<svg viewBox="0 0 16 16" width="{s}" height="{s}" style="flex:none"><rect x="2" y="1.5" width="12" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 4v8M8 6.2l2.6-1.6M8 9.4l-2.6-1.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg>'
def glyph(s=16): return GLYPH.format(s=s)
CSS = """
:root{--page:#050506;--rail:#050506;--side:#0b0b0c;--main:#111214;--panel:#0d0d0f;--raise:#16171a;--line:#26272b;--line2:#3a3b40;--ink:#e6e8eb;--muted:#9a9ea6;--faint:#6b6e75;--brand:#e11d2e;--accent:#ff2a3d;--ok:#3fd0a8;--pending:#e0b862;--info:#8fb4ff;--violet:#b69cff}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;background:var(--page);color:var(--ink);font-family:'Inter',system-ui,sans-serif;-webkit-font-smoothing:antialiased;font-size:14px}
h1,h2,h3,.display{font-family:'Chakra Petch',sans-serif;font-weight:700;letter-spacing:.01em}
.mono{font-family:'JetBrains Mono',monospace}
.kicker{font-family:'JetBrains Mono',monospace;font-size:12px;letter-spacing:.22em;color:var(--muted);text-transform:uppercase}.kicker b{color:var(--accent);font-weight:600}
.muted{color:var(--muted)}.faint{color:var(--faint)}
.row{display:flex;align-items:center;gap:10px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:40px;padding:0 18px;border-radius:8px;font-weight:600;font-size:14px;border:1px solid transparent;white-space:nowrap}
.btn.primary{background:var(--brand);color:#fff;box-shadow:0 6px 24px rgba(225,29,46,.25)}
.btn.ghost{border-color:var(--line2);color:var(--ink)}
.btn.quiet{background:var(--raise);color:var(--ink)}
.btn.lg{height:50px;padding:0 26px;font-size:15px;border-radius:10px}
.ex{display:inline-block;font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.14em;color:var(--pending);border:1px solid rgba(224,184,98,.45);border-radius:4px;padding:1px 5px;vertical-align:middle;text-transform:uppercase;font-weight:500;line-height:1.5}
.tag{display:inline-block;font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.1em;border-radius:4px;padding:1px 5px;text-transform:uppercase;vertical-align:middle;font-weight:600}
.tag.agent{background:rgba(143,180,255,.14);color:var(--info)} .tag.glyph{background:rgba(255,42,61,.14);color:#ff7a85} .tag.human{background:rgba(63,208,168,.12);color:var(--ok)}
.note{position:absolute;bottom:8px;right:14px;font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:.12em;color:#55575d;text-transform:uppercase;z-index:50}
.input{display:flex;align-items:center;gap:10px;height:44px;border:1px solid var(--line2);border-radius:8px;background:#08080a;padding:0 14px;color:var(--ink)}
.check{width:18px;height:18px;border-radius:5px;border:1px solid var(--line2);display:inline-flex;align-items:center;justify-content:center;font-size:11px;flex:none}
.check.on{background:var(--brand);border-color:var(--brand);color:#fff}
.toggle{width:40px;height:22px;border-radius:999px;background:var(--line2);position:relative;flex:none}.toggle.on{background:var(--brand)}
.toggle::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff}.toggle.on::after{left:21px}
.seg{display:flex;border:1px solid var(--line2);border-radius:8px;overflow:hidden}.seg div{flex:1;padding:9px 12px;font-size:13px;color:var(--muted);border-right:1px solid var(--line2);text-align:center}.seg div:last-child{border-right:0}.seg div.on{background:rgba(255,42,61,.12);color:var(--ink);box-shadow:inset 0 -2px 0 var(--accent)}
.slider{height:4px;background:var(--line);border-radius:4px;position:relative;margin:12px 0 4px}.slider i{position:absolute;left:0;top:0;height:4px;background:var(--accent);border-radius:4px}.slider b{position:absolute;top:-6px;width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid var(--accent)}
/* client shell */
.shell{display:grid;grid-template-columns:72px 248px 1fr 248px;height:100vh;position:relative}
.rail{background:var(--rail);display:flex;flex-direction:column;align-items:center;gap:8px;padding:12px 0;border-right:1px solid #121316}
.hicon{position:relative;width:48px;height:48px;border-radius:50%;background:var(--raise);display:flex;align-items:center;justify-content:center;font-family:'Chakra Petch';font-weight:700;font-size:15px;color:var(--ink)}
.hicon.sel{border-radius:15px;background:#2a0f13;color:#ff9aa3;box-shadow:inset 0 0 0 1px rgba(255,42,61,.5)}
.hicon .pip{position:absolute;left:-12px;width:4px;border-radius:0 4px 4px 0;background:var(--ink)}
.hicon.sel .pip{height:36px} .hicon .pip.s{height:8px}
.hicon.add{color:var(--ok);font-size:24px;font-family:Inter;font-weight:400}
.rail .sep{width:32px;height:2px;background:var(--line);border-radius:2px}
.badge{position:absolute;bottom:-3px;right:-3px;min-width:18px;height:18px;border-radius:9px;background:var(--brand);color:#fff;font:600 10px Inter;display:flex;align-items:center;justify-content:center;border:3px solid var(--rail);padding:0 3px}
.side{background:var(--side);display:flex;flex-direction:column;border-right:1px solid #141518}
.side-head{height:52px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:1px solid #18191c;font-weight:600;font-size:15px}
.cat{font-family:'JetBrains Mono',monospace;font-size:10.5px;letter-spacing:.14em;color:var(--faint);text-transform:uppercase;padding:18px 16px 6px;display:flex;justify-content:space-between}
.ch{display:flex;align-items:center;gap:8px;margin:1px 8px;padding:6px 8px;border-radius:6px;color:var(--muted);font-size:14.5px}
.ch.sel{background:var(--raise);color:var(--ink)} .ch .hash{color:var(--faint);font-size:17px;width:16px;text-align:center}
.ch.unread{color:var(--ink);font-weight:600}
.me{margin-top:auto;height:56px;background:#08080a;display:flex;align-items:center;gap:10px;padding:0 10px;border-top:1px solid #141518}
.av{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 12px 'Chakra Petch';flex:none;position:relative}
.av .st{position:absolute;bottom:-2px;right:-2px;width:12px;height:12px;border-radius:50%;border:3px solid var(--panel)}
.main{background:var(--main);display:flex;flex-direction:column;min-width:0}
.main-head{height:52px;display:flex;align-items:center;gap:10px;padding:0 18px;border-bottom:1px solid #1c1d21;font-weight:600}
.msgs{flex:1;padding:14px 22px;display:flex;flex-direction:column;gap:16px;overflow:hidden}
.msg{display:flex;gap:14px}.msg .av{width:40px;height:40px;font-size:13px}
.msg .who{font-weight:600;font-size:14.5px}.msg .time{color:var(--faint);font-size:11.5px;margin-left:6px}
.msg .body{color:#d3d6da;line-height:1.5;margin-top:3px;font-size:14.5px}
.embed{margin-top:8px;border-left:3px solid var(--accent);background:var(--panel);border-radius:4px 8px 8px 4px;padding:12px 14px;max-width:560px}
.composer{margin:0 22px 22px;height:46px;border-radius:10px;background:#1a1b1e;display:flex;align-items:center;padding:0 16px;color:var(--faint);gap:12px}
.members{background:var(--panel);padding:8px 8px;border-left:1px solid #141518}
.mem{display:flex;align-items:center;gap:10px;padding:5px 8px;border-radius:6px;font-size:14px;color:var(--muted)}
.overlay{position:absolute;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;z-index:20}
.modal{background:#111214;border:1px solid var(--line);border-radius:14px;box-shadow:0 30px 80px rgba(0,0,0,.6)}
"""
HEAD = """<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&display=swap" rel="stylesheet">
<style>%s</style></head><body>""" % CSS
def page(body, extra_css=''):
    return HEAD.replace('</style>', extra_css + '</style>') + body + '</body></html>'
