"""Periodic, color-only Mediterranean island game materials. No directional lighting."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from PIL import Image, ImageDraw, ImageCms

N=1023
Y,X=np.mgrid[0:N,0:N].astype(np.float32)/N
rng=np.random.default_rng(20261206)
OUT=Path("design-inbox/textures")
OUT.mkdir(parents=True,exist_ok=True)
ICC=ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
def grid(nx,ny=None):
    ny=nx if ny is None else ny
    a=rng.random((ny,nx)).astype(np.float32)
    return map_coordinates(a,[Y*ny,X*nx],order=3,mode="grid-wrap")
def noise(scales=(5,13,31,73,161),weights=(.33,.27,.19,.13,.08)):
    return sum(w*grid(s) for s,w in zip(scales,weights))-.5
def palette(base, variation, v):
    return np.array(base,dtype=np.float32)[None,None,:]+v[...,None]*np.array(variation,dtype=np.float32)
def blend(a,b,w):
    return a*(1-w[...,None])+np.asarray(b)*w[...,None]
def smooth(a,b,x):
    v=np.clip((x-a)/(b-a),0,1)
    return v*v*(3-2*v)
def canvas(a):
    return Image.fromarray(np.uint8(np.clip(a,0,255)),"RGB")
def save(name,a):
    a=np.asarray(a if isinstance(a,Image.Image) else canvas(a))
    # Duplicate first texel at last coordinate so opposite borders match exactly.
    a=np.pad(a,((0,1),(0,1),(0,0)),mode="wrap")
    im=Image.fromarray(a,"RGB")
    assert im.size==(1024,1024)
    assert np.array_equal(a[0],a[-1]) and np.array_equal(a[:,0],a[:,-1])
    im.save(OUT/name,icc_profile=ICC,optimize=True)
    with Image.open(OUT/name) as check:
        check.load(); assert check.size==(1024,1024) and check.mode=="RGB"
    print(name, (OUT/name).stat().st_size, "opposite borders identical")
def periodic_draw(im,xy,r,draw):
    x,y=xy
    for ox in (-N,0,N):
        for oy in (-N,0,N):
            if -r<=x+ox<N+r and -r<=y+oy<N+r:
                draw(ImageDraw.Draw(im),x+ox,y+oy)
def poly_stone(d,x,y,rx,ry,col,ang):
    pts=[]
    for j in range(7):
        t=ang+2*np.pi*j/7
        k=rng.uniform(.76,1.05)
        pts.append((x+rx*np.cos(t)*k,y+ry*np.sin(t)*k))
    d.polygon(pts,fill=col)
def flecks(a,count,lo,hi,colors):
    im=canvas(a)
    for _ in range(count):
        x,y=rng.uniform(0,N,2); rx=rng.uniform(lo,hi); ry=rx*rng.uniform(.45,.85)
        col=tuple(int(t) for t in colors[rng.integers(len(colors))])
        angle=rng.uniform(0,6.283)
        # Use same vertices on wrapped copies.
        pts=np.array([(rx*np.cos(angle+j*2*np.pi/7),ry*np.sin(angle+j*2*np.pi/7)) for j in range(7)])
        periodic_draw(im,(x,y),rx+2,lambda d,u,v:d.polygon([tuple(p+[u,v]) for p in pts],fill=col))
    return im
# 01 grass: small non-directional brush clusters, varied green, very sparse wildflowers.
v=noise()
a=palette((146,183,55),(156,119,70),v)
a+=grid(220)[...,None]*np.array([7,6,3])
im=canvas(a)
greens=[(119,157,52),(132,173,51),(166,194,67),(182,202,77),(156,187,58),(107,152,52),(196,207,87)]
for _ in range(11500):
    x,y=rng.uniform(0,N,2); ang=rng.uniform(0,2*np.pi); length=rng.uniform(3,13); width=rng.uniform(1,3)
    c=greens[rng.integers(len(greens))]
    dx,dy=np.cos(ang),np.sin(ang); px,py=-dy,dx
    pts=np.array([(0,0),(width*px+dx*length*.42,width*py+dy*length*.42),(dx*length,dy*length),(-width*px+dx*length*.42,-width*py+dy*length*.42)])
    periodic_draw(im,(x,y),length+1,lambda d,u,v:d.polygon([tuple(p+[u,v]) for p in pts],fill=c))
for _ in range(29):
    x,y=rng.uniform(0,N,2)
    for _ in range(int(rng.integers(1,4))):
        xx,yy=x+rng.uniform(-10,10),y+rng.uniform(-10,10); r=rng.uniform(1.3,2.1)
        def flower(d,u,v):
            for i in range(5):
                ang=i*2*np.pi/5; a=u+np.cos(ang)*r*1.2; b=v+np.sin(ang)*r*1.2
                d.ellipse((a-r,b-r,a+r,b+r),fill=(245,240,215))
            d.ellipse((u-r*.65,v-r*.65,u+r*.65,v+r*.65),fill=(227,182,53))
        periodic_draw(im,(xx,yy),6,flower)
save("01_grass.png",im)
# 02 packed dirt path: soft earth variations and small irregular stones.
v=noise((5,14,38,85,190),(.25,.26,.24,.17,.08))
a=palette((205,181,132),(105,96,86),v)
a+=(grid(290)-.5)[...,None]*np.array([12,13,12])
im=flecks(a,530,1.4,6.8,[(185,163,124),(218,196,150),(174,154,120),(232,211,166),(196,175,138)])
save("02_dirt_path.png",im)
# Periodic cell computation: distance to two nearest jittered sites.
def cells(nx,ny,jitter,wx=0,wy=0):
    u=(X*nx+wx)%nx; v=(Y*ny+wy)%ny
    gx=np.floor(u).astype(np.int32);gy=np.floor(v).astype(np.int32)
    f1=np.full((N,N),1e9,dtype=np.float32);f2=f1.copy()
    ident=np.zeros((N,N),np.int32)
    jx=rng.uniform(-jitter,jitter,(ny,nx));jy=rng.uniform(-jitter,jitter,(ny,nx))
    for ox in (-1,0,1):
        for oy in (-1,0,1):
            ix=(gx+ox)%nx; iy=(gy+oy)%ny
            d=(u-(gx+ox+.5+jx[iy,ix]))**2+(v-(gy+oy+.5+jy[iy,ix]))**2
            better=d<f1
            f2=np.where(better,f1,np.minimum(f2,d))
            f1=np.minimum(f1,d)
            ident=np.where(better,iy*nx+ix,ident)
    return np.sqrt(f1),np.sqrt(f2)-np.sqrt(f1),ident
# 03 limestone cliff: irregular fractured faces, sparse olive moss; color variation, not light or cast shadow.
_,gap,idx=cells(7,9,.30,.34*noise(),.28*noise())
v=noise((5,17,37,93,180),(.22,.26,.25,.17,.10))
tone=rng.uniform(-.25,.25,63)[idx]+v*.55
a=palette((181,180,167),(125,119,111),tone)
# Narrow stepped fault lines and thin secondary fractures.
fault=1-smooth(.017,.063,gap)
a=blend(a,(119,119,111),fault*.72)
_,g2,_=cells(18,16,.28,.19*grid(11),.19*grid(9))
a=blend(a,(141,143,129),(1-smooth(.009,.028,g2))*.16)
moss=smooth(.63,.77,grid(13)) * smooth(.035,.10,gap) * (0.5+0.5*grid(74))
a=blend(a,(119,141,75),moss*.8)
save("03_rock_cliff.png",a)
# 04 cut masonry: 8 staggered courses, individually toned limestone blocks.
rows=8; cols=5
y=(Y*rows+.025*grid(12))%rows
row=np.floor(y).astype(int);fy=y-row
x=(X*cols+(row%2)*.5+.022*grid(16))%cols
col=np.floor(x).astype(int);fx=x-col
id=row*cols+col
t=rng.uniform(-.25,.25,rows*cols)[id]+noise()*.45
a=palette((210,202,184),(111,106,95),t)
# Rounded chipped corners with a narrow mortar line; uniform tone around all sides.
dx=np.minimum(fx,1-fx);dy=np.minimum(fy,1-fy)
d=np.minimum(dx*1.3,dy)
m=1-smooth(.025,.045,d+.014*(grid(64)-.5))
a=blend(a,(154,150,137),m)
save("04_stone_wall.png",a)
# 05 terracotta tiles: overlapping scalloped seams, no baked highlights.
rows=12;cols=10
y=(Y*rows+.013*grid(18))%rows
row=np.floor(y).astype(int);fy=y-row
x=(X*cols+(row%2)*.5+.012*grid(19))%cols
col=np.floor(x).astype(int);fx=x-col
id=row*cols+col
t=rng.uniform(-.29,.29,rows*cols)[id]+noise()*.45
a=palette((181,79,48),(111,101,77),t)
# Repeating curved joint outlines; all joints have the same ambient-color treatment.
horizontal=np.minimum(np.abs(fy-.105*(np.cos(2*np.pi*fx)+1)),1-np.abs(fy-.105*(np.cos(2*np.pi*fx)+1)))
vertical=np.minimum(fx,1-fx)
joint=np.maximum(1-smooth(.015,.048,horizontal),1-smooth(.025,.055,vertical))
a=blend(a,(118,55,36),joint*.74)
save("05_red_roof.png",a)
# 06 warm lime plaster, subtle trowel grain, nearly white.
v=noise((4,10,24,61,155),(.35,.23,.2,.13,.09))
a=palette((232,222,204),(49,48,48),v)
a+=(grid(310)-.5)[...,None]*np.array([9,10,12])
save("06_white_plaster.png",a)
# 07 aged timber: staggered planks, grain bands and sparse knots.
rows=7;cols=3
yy=(Y*rows+.014*grid(20))%rows;row=np.floor(yy).astype(int);fy=yy-row
xx=(X*cols+(row%3)/3+.008*grid(11))%cols;col=np.floor(xx).astype(int);fx=xx-col
id=row*cols+col
grain=(grid(7,190)-.5)*.65+(grid(25,300)-.5)*.25
grain+=.12*np.sin(2*np.pi*(Y*104+2.4*grid(8,16)))
t=rng.uniform(-.23,.23,rows*cols)[id]+grain+noise()*.35
a=palette((159,112,69),(123,101,76),t)
joint=np.maximum(1-smooth(.008,.025,np.minimum(fy,1-fy)),1-smooth(.006,.018,np.minimum(fx,1-fx)))
a=blend(a,(91,65,43),joint*.8)
for _ in range(17):
    x,y=rng.uniform(0,1,2)
    dx=np.minimum(abs(X-x),1-abs(X-x));dy=np.minimum(abs(Y-y),1-abs(Y-y))
    rad=np.sqrt((dx/.032)**2+(dy/.009)**2)
    w=(1-smooth(.6,1.3,rad))*(.5+.5*np.cos(rad*19))
    a=blend(a,(106,73,44),w*.32)
save("07_wood_planks.png",a)
# 08 sand: pale fine grains, softly irregular ripples and shells excluded.
v=noise((4,11,26,77,193),(.29,.27,.20,.15,.09))
ripple=np.sin(2*np.pi*(Y*12+1.2*grid(6)+.35*grid(15)))*.035
a=palette((235,217,174),(65,62,53),v+ripple)
a+=(grid(340)-.5)[...,None]*np.array([13,14,15])
save("08_beach_sand.png",a)
# 09 shallow water: turquoise and subtle periodic caustic tracery, without reflected sun or a lighting direction.
_,gap,idx=cells(13,13,.33,.65*grid(9),.65*grid(10))
v=noise((4,11,26,55,120),(.32,.25,.21,.14,.08))
a=palette((54,179,174),(100,107,105),v)
caustic=(1-smooth(.012,.12,gap))*.32*(.7+.3*grid(16))
a=blend(a,(159,234,211),caustic)
_,g2,_=cells(23,22,.25,.38*grid(10),.38*grid(10))
a=blend(a,(117,220,205),(1-smooth(.008,.055,g2))*.12)
save("09_shallow_water.png",a)
# Preview: show repeats with the same source texels; no preview is copied to main.
tiles=sorted(OUT.glob("*.png"))
assert len(tiles)==9
montage=Image.new("RGB",(768,768))
for i,p in enumerate(tiles):
    im=Image.open(p).resize((128,128),Image.Resampling.LANCZOS)
    for y in range(2):
        for x in range(2):montage.paste(im,((i%3)*256+x*128,(i//3)*256+y*128))
montage.save("texture-preview.png")
print("Validated 9 sRGB PNGs; 1024x1024, RGB, equal opposite edges.")
