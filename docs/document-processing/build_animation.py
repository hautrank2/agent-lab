"""Render the final document-processing animation from local assets.

Requires Python 3, Pillow and imageio-ffmpeg. Run with --render.
Outputs are overwritten in this feature directory; runtime logs go to .tmp.
"""
from pathlib import Path
import math
import subprocess
import sys

ROOT=Path(__file__).resolve().parent
ASSETS=ROOT/'assets'
RUNTIME=ROOT.parents[1]/'.tmp'/'document-processing-render'
RUNTIME.mkdir(parents=True,exist_ok=True)
ys=[260+175*i for i in range(5)]
centers=[y+80 for y in ys]
if '--render' not in sys.argv:
    print('Usage: python docs/document-processing/build_animation.py --render')
    sys.exit()

dependency_fallback=ROOT.parents[1]/'.tmp'/'animation-deps'
if dependency_fallback.is_dir():sys.path.insert(0,str(dependency_fallback))
import imageio_ffmpeg
from PIL import Image,ImageDraw,ImageFont
base=Image.open(ASSETS/'background.png').convert('RGBA')
icons=[Image.open(ASSETS/f'icon-{i}.png').convert('RGBA') for i in range(5)]
font_path='C:/Windows/Fonts/segoeui.ttf'
bold_path='C:/Windows/Fonts/segoeuib.ttf'
fonts={size:ImageFont.truetype(bold_path,size) for size in [12,14,16,17,18,20,22]}
def smooth(z):
    z=max(0,min(1,z));return z*z*(3-2*z)
COLORS=['#D9EDF8','#DFD6F4','#C5EADF']
INK=['#027BB9','#8460B5','#338E7A']
VALUES=['[.36,-.80,.48]','[.60,.00,-.80]','[-.48,.64,.60]']
def mix(a,b,p):return a+(b-a)*p
def page_image(index):
    im=Image.new('RGBA',(60,108));d=ImageDraw.Draw(im)
    d.rounded_rectangle((0,0,59,107),5,fill='white',outline=INK[index],width=2)
    d.polygon([(43,1),(58,16),(43,16)],fill=COLORS[index])
    for j in range(7):
        d.line((9,24+j*10,49-(j%2)*9,24+j*10),fill=INK[index],width=2)
    return im
PAGES=[page_image(i) for i in range(3)]
def payload(stage,p=1):
    # Every frame is drawn from moving page/strip geometry, never an icon crossfade.
    p=smooth(p)
    im=Image.new('RGBA',(176,168));d=ImageDraw.Draw(im)
    d.ellipse((12,146,166,162),fill=(20,65,100,22))
    if stage==0 or stage==1:
        opening=0 if stage==0 else p
        for j in range(3):
            # Pages start inside a closed document and physically fan apart.
            x=round(mix(53,18+39*j,opening))
            y=round(mix(22,22-6*(j==1),opening))
            im.alpha_composite(PAGES[j],(x,y))
        d=ImageDraw.Draw(im)
        cover=smooth(min(1,opening*1.7))
        # Cover pivots around its spine, then folds away to expose the page stack.
        edge=53+60*math.cos(math.pi*cover)
        tilt=16*math.sin(math.pi*cover)
        if opening<.65:
            d.polygon([(53,22),(edge,22+tilt),(edge,130+tilt),(53,130)],fill='#B7E3F7',outline='#027BB9')
            if cover<.45:
                d.text((83,80),'DOCX',font=fonts[17],anchor='mm',fill='#027BB9')
        if opening>.78:
            for j in range(3):
                d.rounded_rectangle((20+j*39,132,49+j*39,148),4,fill=INK[j])
                d.text((35+j*39,140),str(j+1),font=fonts[12],anchor='mm',fill='white')
    elif stage==2:
        # Cut each existing page into three physical strips, then regroup strips into chunks.
        cut=smooth((p-.15)/.75)
        for col in range(3):
            for row in range(3):
                fragment=PAGES[col].crop((0,row*36,60,(row+1)*36))
                w=round(mix(60,48,cut));h=round(mix(36,32,cut))
                fragment=fragment.resize((w,h),Image.Resampling.LANCZOS)
                x=round(mix(18+39*col,15+48*col,cut))
                y=round(mix(22-6*(col==1)+36*row,22+42*row,cut))
                im.alpha_composite(fragment,(x,y))
        d=ImageDraw.Draw(im)
        if .04<p<.65:
            for j in range(3):
                for row in [1,2]:
                    yy=22-6*(j==1)+36*row
                    for k in range(5):d.line((19+39*j+k*11,yy,24+39*j+k*11,yy),fill='#E39752',width=2)
        if cut>.7:
            for row in range(3):
                y=22+42*row
                d.rounded_rectangle((14,y,160,y+32),5,outline=INK[row],width=2)
                # Shared boundary band illustrates overlap between neighboring chunks.
                d.line((24,y+28,65,y+28),fill='#D4A768',width=3)
    elif stage==3:
        # The same three chunk rectangles stretch into vector rows; their strokes become digits.
        for row in range(3):
            q=smooth((p-row*.10)/.8)
            y=mix(22+42*row,19+44*row,q)
            left=mix(14,7,q);right=mix(160,169,q)
            d.rounded_rectangle((left,y,right,y+34),round(mix(5,9,q)),fill=COLORS[row],outline=INK[row],width=2)
            for col in range(3):
                x0=24+col*45
                shrink=1-smooth(q/.55)
                if shrink>0:
                    d.line((x0,y+15,x0+28*shrink,y+15),fill=INK[row],width=3)
            # Numeric components resolve from left to right inside the moving chunk geometry.
            count=round(len(VALUES[row])*smooth((q-.25)/.65))
            if count:d.text((88,y+17),VALUES[row][:count],font=fonts[17],anchor='mm',fill=INK[row])
            scan=mix(left+6,right-6,q)
            if .1<q<.93:d.line((scan,y+5,scan,y+29),fill='white',width=2)
    else:
        # Numeric rows compress into storage layers, preserving the same three data groups.
        for row in range(2,-1,-1):
            q=smooth((p-(2-row)*.08)/.8)
            y=mix(19+44*row,36+31*row,q)
            left=mix(7,25,q);right=mix(169,151,q)
            d.rounded_rectangle((left,y,right,y+34),round(mix(9,13,q)),fill=COLORS[row],outline=INK[row],width=2)
            if q<.7:
                # Numbers move down into the layer rather than swapping to a database icon.
                value=VALUES[row][:max(0,round(len(VALUES[row])*(1-q/.7)))]
                d.text((88,y+17+q*8),value,font=fonts[17],anchor='mm',fill=INK[row])
            if q>.15:
                hh=2+18*smooth((q-.15)/.85)
                d.ellipse((left,y-hh/2,right,y+hh/2),fill=COLORS[row],outline=INK[row],width=1)
        if p>.78:
            q=smooth((p-.78)/.22);rr=18*q
            d.ellipse((145-rr,133-rr,145+rr,133+rr),fill='#027BB9')
            if q>.5:d.line((136,133,143,140,155,124),fill='white',width=3)
    return im

def state(time):
    stage=min(4,int(time/3.8))
    local=time-stage*3.8
    x,y=700.0,float(centers[stage])
    traveling=stage<4 and local>=2.8
    if traveling:
        q=local-2.8
        if q<.3:x=700+225*smooth(q/.3)
        elif q<.7:x,y=925,centers[stage]+175*smooth((q-.3)/.4)
        else:x,y=925-225*smooth((q-.7)/.3),centers[stage+1]
    morph=max(0,min(1,(local-.35)/2.0))
    if traveling:morph=1
    alpha=min(smooth(time/.35),1-smooth((time-18.6)/1.1))
    return stage,x,y,stage,morph,alpha,traveling,local

def render(time):
    im=base.copy();overlay=Image.new('RGBA',im.size);d=ImageDraw.Draw(overlay)
    # Continuous particle flow on the right-hand transport rail.
    for k in range(-2,24):
        cy=340+((time*56)%40)+k*40
        if 342<cy<1040:
            d.line((925,cy-17,925,cy),fill=(2,123,185,55),width=10)
            d.ellipse((920,cy-5,930,cy+5),fill=(2,123,185,215))
    for i,y in enumerate(ys):
        for k in range(4):
            x=925-((time*62.5+k*33)%125)
            d.ellipse((x-3,y+77,x+3,y+83),fill=(2,123,185,150))
    stage,cx,cy,old,morph,opacity,traveling,local=state(time)
    strength=(.35 if traveling else .9)*opacity
    d.rounded_rectangle((45,ys[stage],795,ys[stage]+160),20,outline=(2,123,185,int(245*strength)),width=3)
    if not traveling and stage>0 and .35<local<2.35:
        # A restrained expanding ring marks the transformation while the payload is stopped.
        phase=(local-.35)/2.0
        radius=60+phase*22
        d.ellipse((cx-radius,cy-radius,cx+radius,cy+radius),outline=(2,123,185,int(100*(1-phase))),width=3)
    im=Image.alpha_composite(im,overlay)
    for i,y in enumerate(ys):
        bob=round(3*math.sin(2*math.pi*time/4+i*.8))
        im.alpha_composite(icons[i],(56,y+30+bob))
    token=payload(stage,morph)
    token.putalpha(token.getchannel('A').point(lambda v:int(v*opacity)))
    im.alpha_composite(token,(round(cx-88),round(cy-84)))
    return im.convert('RGB')

ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
mp4=ROOT/'document-processing.mp4'
log=open(RUNTIME/'encode.log','w')
proc=subprocess.Popen([ffmpeg,'-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1350','-r','30','-i','-','-an','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(mp4)],stdin=subprocess.PIPE,stderr=log)
for frame in range(600):
    proc.stdin.write(render(frame/30).tobytes())
    if frame%90==0:print(f'V4: {frame}/600 frames',flush=True)
proc.stdin.close()
if proc.wait():raise RuntimeError('MP4 encode failed')
log.close()
render(5.5).save(ROOT/'poster.png')
subprocess.run([ffmpeg,'-y','-i',str(mp4),'-filter_complex','fps=15,scale=648:810:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=3','-loop','0',str(ROOT/'document-processing.gif')],stderr=subprocess.DEVNULL,check=True)
print('Final MP4, GIF and poster rendered',flush=True)
