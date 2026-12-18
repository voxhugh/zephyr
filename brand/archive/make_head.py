"""从源图裁出纯头部（去衣领），居中正方形画布，透明底。复用 make_logo 的编解码。"""
import sys, os
sys.path.insert(0, r"C:/_Dev/Win/steam-vault/brand")
from make_logo import read_png, solid_preview, write_png, OUT

SRC = r"C:/Users/voxhu/Downloads/黑白漫画风忧郁少女头像.png"

def crop_box(rows, W, H, ch, box, TN=512):
    x0,y0,x1,y1 = box
    bw,bh = x1-x0, y1-y0
    side = max(bw,bh)
    ox,oy = (side-bw)//2, (side-bh)//2
    out=[]
    for ty in range(TN):
        row=bytearray(TN*ch)
        sy=y0 + ty*side/TN - oy
        for tx in range(TN):
            sx=x0 + tx*side/TN - ox
            ix,iy=int(sx),int(sy)
            o=tx*ch
            if 0<=iy<H and 0<=ix<W:
                row[o:o+ch]=rows[iy][ix*ch:ix*ch+ch]
        out.append(row)
    return out

def main():
    W,H,ch,rows=read_png(SRC)
    # 头部：x 覆盖全宽头发，y 从顶到下巴尖(约820)，去掉下方衣领
    box=(100, 0, 1254, 820)
    head=crop_box(rows,W,H,ch,box,512)
    write_png(os.path.join(OUT,'zephyr-head-512.png'),512,512,head)
    solid_preview(os.path.join(OUT,'head-preview-dark.png'),head,(12,16,22),512,512)
    solid_preview(os.path.join(OUT,'head-preview-light.png'),head,(255,255,255),512,512)
    print('done', box)
if __name__=='__main__': main()
