import sys
from PIL import Image
# mean luminance of columns x0..x1 in rows y0..y1 step, printed per 20 px band
for f in sys.argv[1:]:
    im=Image.open(f).convert('L'); W,H=im.size
    out=[]
    for y in range(780,1000,20):
        v=[im.getpixel((x,yy)) for x in range(100,700,5) for yy in range(y,y+20,4)]
        out.append(round(sum(v)/len(v)))
    print(f, out)
