# Draws the hero field: strips of land running to the horizon, five chairs, one lit.
import math
W,H=1600,1000; hy=560; vx=800
o=[]
# land strips in one-point perspective
N=22; pal=["#DCD3F7","#E9DFC4","#CFC2F4","#F0E4BF","#D9E2D0","#C6B7F2","#EADDB4","#DDE6D6"]
for i in range(N):
    a=(i-N/2)*210; b=a+210
    ta=(i-N/2)*46; tb=ta+46
    o.append(f'<path d="M{vx+ta:.0f} {hy}L{vx+tb:.0f} {hy}L{vx+b:.0f} {H}L{vx+a:.0f} {H}Z" fill="{pal[(i*3)%len(pal)]}"/>')
    # furrows inside each strip
    for k in range(1,5 if i%2 else 3):
        f=k/(5 if i%2 else 3)
        o.append(f'<path d="M{vx+ta+46*f:.1f} {hy}L{vx+a+210*f:.1f} {H}" stroke="#1B1524" stroke-opacity=".10" stroke-width="1.4"/>')
strips="".join(o)
def chair(x,y,s,cls,ink,fill):
    return f'''<g class="chair {cls}" transform="translate({x} {y}) scale({s})">
<ellipse class="shade" cx="0" cy="4" rx="62" ry="9" fill="#1B1524" opacity=".16"/>
<path d="M-40 -178Q0 -212 40 -178L36 -72H-36Z" fill="{fill}" stroke="{ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M-24 -164Q0 -184 24 -164L22 -88H-22Z" fill="none" stroke="{ink}" stroke-width="3" opacity=".55"/>
<circle cx="0" cy="-132" r="10" fill="none" stroke="{ink}" stroke-width="3"/><path d="M0 -122V-98M0 -106H8M0 -99H6" stroke="{ink}" stroke-width="3" stroke-linecap="round"/>
<path d="M-46 -72H46L52 -52H-52Z" fill="{fill}" stroke="{ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M-48 -52L-52 2M48 -52L52 2M-32 -52L-34 -14M32 -52L34 -14" stroke="{ink}" stroke-width="6" stroke-linecap="round"/>
<path d="M-38 -108H-58V-72M38 -108H58V-72" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>'''
side="".join(chair(x,y,s,"side","#6F6484","#F1ECFB") for x,y,s in [(410,668,.62),(600,634,.5),(1000,634,.5),(1190,668,.62)])
svg=f'''<svg class="field" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6F3EC"/><stop offset=".22" stop-color="#F6F3EC" stop-opacity=".25"/><stop offset="1" stop-color="#F6F3EC" stop-opacity="0"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#7C5CFF" stop-opacity=".62"/><stop offset=".45" stop-color="#B8A4FF" stop-opacity=".30"/><stop offset="1" stop-color="#B8A4FF" stop-opacity="0"/></radialGradient></defs>
<g>{strips}</g><rect x="0" y="{hy-2}" width="{W}" height="{H-hy+2}" fill="url(#fade)"/>
<path d="M0 {hy}Q400 {hy-26} 800 {hy-6}T1600 {hy-14}" fill="none" stroke="#1B1524" stroke-opacity=".28" stroke-width="1.5"/>
<ellipse class="halo" cx="800" cy="650" rx="470" ry="250" fill="url(#glow)"/>{side}
{chair(800,812,1.28,"seat","#1B1524","#FFFDF8")}</svg>'''
html=f'''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Glebehold hero</title><style>
@font-face{{font-family:Young;src:url(node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff2)}}
@font-face{{font-family:Schib;font-weight:400 900;src:url(node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2)}}
@font-face{{font-family:Mart;font-weight:100 800;src:url(node_modules/@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2)}}
:root{{--paper:#F6F3EC;--ink:#1B1524;--soft:#5C5270;--violet:#5B3DF5;--lilac:#CDBDFF;--wheat:#F2C14E;--moss:#2F6B4F;--no:#B93A2B;--line:#1b152422}}
*{{box-sizing:border-box;margin:0}}body{{background:var(--paper);color:var(--ink);font:400 17px/1.55 Schib,sans-serif}}
.hero{{position:relative;min-height:100svh;overflow:hidden;isolation:isolate;background:radial-gradient(60% 46% at 50% 0,#E7DEFF 0,transparent 70%),var(--paper)}}
.hero:after{{content:"";position:absolute;inset:0;z-index:-1;opacity:.35;mix-blend-mode:multiply;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 .1 0 0 0 0 .08 0 0 0 0 .14 0 0 0 .12 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E")}}
.field{{position:absolute;inset:0;width:100%;height:100%;z-index:-2}}
nav{{display:flex;align-items:center;gap:6px;width:min(1080px,calc(100% - 32px));margin:20px auto 0;padding:8px 8px 8px 20px;border:1px solid var(--line);border-radius:16px;background:#fffdf8cc;backdrop-filter:blur(14px);box-shadow:0 10px 40px -18px #5b3df555,inset 0 1px #fff}}
nav b{{font:400 21px Young;margin-right:auto;display:flex;gap:9px;align-items:center}}nav a{{padding:9px 13px;border-radius:10px;font-weight:550;font-size:15px;color:var(--ink);text-decoration:none}}nav a:hover{{background:#5b3df514}}
.btn{{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 22px;border-radius:12px;font-weight:650;text-decoration:none;background:var(--violet);color:#fff!important;box-shadow:0 0 0 1px #4527d8,0 14px 34px -12px #5b3df5cc}}nav .btn{{min-height:42px;padding:0 16px}}nav .btn:hover{{background:#4a2de0}}
.btn.alt{{background:#fffdf8;color:var(--ink)!important;box-shadow:0 0 0 1px var(--line),0 10px 26px -16px #1b1524}}
.copy{{text-align:center;padding:clamp(34px,6.2vh,70px) 20px 0;max-width:940px;margin:auto}}
h1{{font:400 clamp(40px,6.1vw,82px)/1.02 Young,serif;letter-spacing:-.022em;text-wrap:balance}}h1 span{{display:inline-block}}
.copy p{{margin:20px auto 26px;max-width:640px;font-size:clamp(17px,1.4vw,20px);color:#3b324c;text-wrap:pretty}}.cta{{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}}
.plate{{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:flex;gap:0;border-radius:14px;background:#fffdf8f2;border:1px solid var(--line);box-shadow:0 18px 50px -24px #1b1524aa;font-size:14px;white-space:nowrap}}
.plate div{{padding:12px 20px}}.plate div+div{{border-left:1px solid var(--line)}}.plate span{{display:block;color:var(--soft)}}.plate strong{{font:500 13px Mart}}.no{{color:var(--no)}}.yes{{color:var(--moss)}}
.halo{{transform-origin:800px 650px;animation:b 7s ease-in-out infinite}}@keyframes b{{50%{{transform:scale(1.07);opacity:.82}}}}
@media(max-width:760px){{h1{{font-size:clamp(29px,9.1vw,44px)}}.side{{opacity:.0}}nav a:not(.btn){{display:none}}.plate{{width:calc(100% - 32px);white-space:normal}}.plate div{{flex:1;padding:11px 12px}}.plate div:nth-child(3){{display:none}}}}
@media(prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>
<section class="hero">{svg}<nav><b><svg width="24" height="26" viewBox="-60 -215 120 222"><path d="M-40 -178Q0 -212 40 -178L36 -72H-36Z" fill="#5B3DF5"/><path d="M-46 -72H46L52 -52H-52Z" fill="#1B1524"/><path d="M-46 -52L-50 2M46 -52L50 2" stroke="#1B1524" stroke-width="13" stroke-linecap="round"/><circle cy="-132" r="13" fill="#F6F3EC"/></svg>Glebehold</b><a href="#">How it works</a><a href="#">Your club</a><a href="#">Check an account</a><a href="#">Proof</a><a class="btn" href="#">Connect wallet</a></nav>
<div class="copy"><h1><span>The treasurer left.</span> <span>The money didn&rsquo;t.</span></h1><p>A shared account that belongs to the office, not the person. Members vote, the office moves, and the last key stops working.</p><div class="cta"><a class="btn" href="#">Run a handover</a><a class="btn alt" href="#">Start a club</a></div></div>
<div class="plate"><div><span>Last treasurer</span><strong class="no">Refused</strong></div><div><span>New treasurer</span><strong class="yes">Paid 100 USDC</strong></div><div><span>Signatures needed from the last one</span><strong>0</strong></div></div></section></html>'''
open("hero.html","w").write(html)
