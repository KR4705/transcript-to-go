#!/usr/bin/env python3
"""Builds the README images in ../ from the redacted panel crops in this folder.
Needs macOS Google Chrome and node. Run: python3 build.py"""
import html, json, subprocess, pathlib
here = pathlib.Path(__file__).resolve().parent
out = here.parent
chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
sample = subprocess.run(['node', str(here/'sample.js'), str(here.parent.parent/'content.js'), str(here.parent.parent/'manifest.json')], capture_output=True, text=True, check=True).stdout

CSS = """
*{box-sizing:border-box;margin:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;color:#1b1b1f;-webkit-font-smoothing:antialiased}
.card{background:#fff;border-radius:18px;box-shadow:0 18px 50px #2b2f7a26,0 0 0 1px #1b1b1f10;overflow:hidden}
.card img{display:block;width:100%}
.rows{padding:6px 28px 26px}
.row{display:flex;gap:14px;margin-top:20px}
.av{flex:none;width:40px;height:40px;border-radius:50%;background:#e4e5ee}
.ln{height:11px;border-radius:6px;background:#ececf3;margin-top:9px}
.ln.n{width:150px;background:#dcdde8;margin-top:5px}
.ln.t{display:inline-block;width:34px;margin-left:12px;margin-top:0;background:#e6e7ef}
.fade{height:70px;margin-top:-70px;position:relative;background:linear-gradient(#fff0,#fff)}
.pill{display:inline-block;font-size:14px;font-weight:600;color:#3d44a0;background:#e9eafb;border-radius:99px;padding:6px 14px}
.blue{color:#4b53bc}
"""
def rows(n=3):
    w = [(88,62),(70,0),(94,48)]
    return '<div class="rows">'+''.join(f'<div class="row"><div class="av"></div><div style="flex:1"><div class="ln n" style="display:inline-block"></div><span class="ln t"></span><div class="ln" style="width:{a}%"></div>'+(f'<div class="ln" style="width:{b}%"></div>' if b else '')+'</div></div>' for a,b in w[:n])+'</div><div class="fade"></div>'
def panel(img, n=3): return f'<div class="card"><img src="{img}">{rows(n)}</div>'
def page(name, w, h, body, extra='', scale=2):
    (here/f'{name}.html').write_text(f'<!doctype html><meta charset="utf-8"><style>{CSS}{extra}</style><body style="width:{w}px;height:{h}px;overflow:hidden">{body}</body>')
    subprocess.run([chrome,'--headless=new','--disable-gpu','--hide-scrollbars',f'--force-device-scale-factor={scale}',f'--window-size={w},{h}',f'--screenshot={out/(name+".png")}',f'file://{here/(name+".html")}'],capture_output=True,check=True)
    print('built', name+'.png')

# 1. hero
page('hero',1280,640,f"""
<div style="height:640px;background:linear-gradient(135deg,#fff 0%,#eef0fc 100%);display:flex;align-items:center;padding:0 80px;gap:70px">
 <div style="flex:1">
  <div style="display:flex;align-items:center;gap:14px;margin-bottom:34px"><img src="icon.png" width="52" height="52" style="border-radius:12px"><span class="pill">Chrome extension for Microsoft Teams</span></div>
  <h1 style="font-size:66px;line-height:1.04;letter-spacing:-.03em">Transcript<br>Export</h1>
  <p style="font-size:25px;line-height:1.4;color:#44444f;margin-top:26px">Download the Teams meeting transcript, even when the button is <span class="blue" style="font-weight:650">greyed out</span>.</p>
 </div>
 <div style="width:540px">{panel('panel-after.png')}</div>
</div>""")

# 2. before / after
page('before-after',1280,560,f"""
<div style="height:560px;background:#f4f5fb;padding:44px 56px;display:flex;gap:56px;align-items:flex-start">
 <div style="flex:1"><div style="font-size:15px;font-weight:700;letter-spacing:.08em;color:#a23a3a;margin-bottom:14px">BEFORE</div>{panel('panel-before.png')}
  <p style="font-size:20px;line-height:1.4;margin-top:22px;color:#33333c"><b>Download is greyed out</b> for everyone except the person who ran the recording.</p></div>
 <div style="align-self:center;font-size:44px;color:#9aa0d8;margin-top:60px">→</div>
 <div style="flex:1"><div style="font-size:15px;font-weight:700;letter-spacing:.08em;color:#2b7a4b;margin-bottom:14px">AFTER</div>{panel('panel-after.png')}
  <p style="font-size:20px;line-height:1.4;margin-top:22px;color:#33333c"><b>Download works</b> for anyone who can see the transcript.</p></div>
</div>""")

# 3. steps (button crops come from the real "after" screenshot)
def crop(img, x, y, w, h, scale=1): return f'<div style="width:{w*scale}px;height:{h*scale}px;overflow:hidden;border-radius:12px;background:#fff;box-shadow:0 0 0 1px #1b1b1f14;margin:0 auto"><img src="{img}" style="width:{808*scale}px;margin:-{y*scale}px 0 0 -{x*scale}px;display:block"></div>'
file = lambda ext,sub: f'<div style="display:flex;align-items:center;gap:12px;background:#fff;border-radius:12px;box-shadow:0 0 0 1px #1b1b1f14;padding:9px 14px;text-align:left"><div style="width:34px;height:42px;border-radius:6px;background:#eceefb;color:#4b53bc;font-size:11px;font-weight:800;display:grid;place-items:center">{ext}</div><div><div style="font-weight:650;font-size:14.5px;white-space:nowrap">Team sync.{ext.lower()}</div><div style="font-size:12.5px;color:#6b6b76;white-space:nowrap">{sub}</div></div></div>'
step = lambda n,t,s,vis: f'<div style="flex:1;min-width:0;background:#f4f5fb;border-radius:20px;padding:26px 24px 28px;text-align:center"><div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;text-align:left"><div style="width:32px;height:32px;border-radius:50%;background:#4b53bc;color:#fff;font-weight:700;display:grid;place-items:center">{n}</div><div><div style="font-weight:700;font-size:20px">{t}</div><div style="font-size:14.5px;color:#55555f">{s}</div></div></div><div style="height:120px;display:flex;flex-direction:column;justify-content:center;gap:10px">{vis}</div></div>'
page('steps',1280,300,f"""
<div style="height:300px;background:#fff;padding:28px 48px;display:flex;gap:24px;align-items:stretch">
 {step(1,'Open the recap','Go to the Transcript tab',crop('panel-after.png',6,18,540,92,.6))}
 {step(2,'Click Download','Where the greyed-out one was',crop('panel-after.png',526,128,276,92,1))}
 {step(3,'Get your file','Saved to Downloads',file('TXT','Header + transcript')+'<div style="opacity:.8">'+file('VTT','Optional, from the ▾ menu')+'</div>')}
</div>""")

# 4. output: a real run of the txt builder on made-up data
lines = sample.rstrip('\n').split('\n')
cut = lines.index('---')
head = '\n'.join(html.escape(l) for l in lines[:cut]); body = '\n'.join(html.escape(l) for l in lines[cut:])
page('output',1280,520,f"""
<div style="height:520px;background:#f4f5fb;padding:40px 56px;display:flex;gap:30px;align-items:flex-start">
 <div class="card" style="flex:1"><div style="background:#f1f2f6;padding:11px 16px;display:flex;gap:7px;align-items:center;border-bottom:1px solid #e3e3ea"><i style="width:11px;height:11px;border-radius:50%;background:#ff5f57"></i><i style="width:11px;height:11px;border-radius:50%;background:#febc2e"></i><i style="width:11px;height:11px;border-radius:50%;background:#28c840"></i><span style="margin-left:12px;font-size:13px;color:#55555f">Weekly sync 2026-12-07.txt <span style="color:#9a9aa5">· sample data</span></span></div>
 <pre style="font:13.5px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;padding:0 24px 20px;white-space:pre-wrap;color:#2a2a33"><span style="display:block;background:#eef0ff;margin:0 -24px 8px;padding:16px 24px 10px;border-left:4px solid #4b53bc">{head}</span>{body}</pre></div>
 <div style="width:210px;padding-top:10px;font-size:16px;line-height:1.5;color:#33333c"><div style="border-left:4px solid #4b53bc;padding-left:12px;margin-bottom:22px"><b>Metadata header</b><br>Title, date, length, speakers with word counts, and whether the capture is complete.</div><div style="border-left:4px solid #c9cadb;padding-left:12px"><b>The transcript</b><br>One <code>[m:ss] Speaker: text</code> line per entry. Paste it straight into an AI assistant.</div></div>
</div>""")

# 5. YouTube thumbnail, 1280x720 at 1x (stays under YouTube's 2 MB limit)
tag = lambda t, c: f'<div style="position:absolute;left:0;top:-48px;background:{c};color:#fff;font-size:24px;font-weight:800;letter-spacing:.08em;padding:7px 16px;border-radius:10px;box-shadow:0 6px 16px #0003;z-index:2">{t}</div>'
pcard = lambda img, t, c, extra='': f'<div style="position:relative;{extra}"><div class="card" style="border-radius:20px">{tag(t, c)}<img src="{img}"></div></div>'
page('thumbnail',1280,720,f"""
<div style="position:relative;height:720px;background:linear-gradient(135deg,#ffffff 0%,#e6e9fb 100%);overflow:hidden">
 <div style="position:absolute;left:64px;top:62px;display:flex;align-items:center;gap:14px"><img src="icon.png" width="56" height="56" style="border-radius:14px"><span style="font-size:30px;font-weight:700;color:#3d44a0;letter-spacing:-.01em">Transcript Export</span></div>
 <div style="position:absolute;left:64px;top:170px;width:560px">
  <div style="font-size:94px;font-weight:850;letter-spacing:-.04em;line-height:.98;color:#1b1b1f">Teams<br>transcript<br><span style="color:#4b53bc">greyed out?</span></div>
  <div style="display:inline-block;margin-top:38px;background:#4b53bc;color:#fff;font-size:46px;font-weight:800;letter-spacing:-.02em;padding:14px 30px;border-radius:16px;box-shadow:0 12px 30px #4b53bc55">Fixed in 1 click</div>
 </div>
 <div style="position:absolute;left:700px;top:150px;width:520px">{pcard('panel-before.png','BEFORE','#a23a3a')}</div>
 <div style="position:absolute;left:938px;top:330px;font-size:64px;color:#4b53bc;line-height:1;z-index:3;font-weight:800">↓</div>
 <div style="position:absolute;left:700px;top:462px;width:520px">{pcard('panel-after.png','AFTER','#2b7a4b')}</div>
</div>""", scale=1)
