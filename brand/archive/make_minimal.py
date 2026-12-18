"""极简 logo：头部原样保留，衣领用 alpha 渐变淡出，不做任何重画。
源图透明底 + 白头发 + 黑线条，RGB 全程不动，只调衣领区的 alpha。
"""
import sys, os
sys.path.insert(0, r"C:/_Dev/Win/steam-vault/brand")
from make_logo import read_png, solid_preview, write_png, OUT
from make_head import crop_box

SRC = r"C:/Users/voxhu/Downloads/黑白漫画风忧郁少女头像.png"

def fade_collar(rows, W, H, ch, y_start=795, y_end=905, factor=0.05):
    for y in range(H):
        if y <= y_start:
            continue
        if y >= y_end:
            m = factor
        else:
            t = (y-y_start)/(y_end-y_start)
            m = 1 - t*(1-factor)
        ai = 3 if ch==4 else 0
        for x in range(W):
            rows[y][x*ch+ai] = int(rows[y][x*4-4+3]*m) if False else int(rows[y][x*ch+3]*m)

def main():
    W,H,ch,rows=read_png(SRC)
    fade_lower(rows,W,H,ch,800,920,0.05)
    head=crop_box(rows,W,H,ch,(100,0,1254,1000),512)
    write_png(os.path.join(OUT,'zephyr-minimal-512.png'),512,512,head)
    solid_preview(os.path.join(OUT,'minimal-preview-dark.png'),head,(12,16,22),512,512)
    solid_preview(os.path.join(OUT,'minimal-preview-light.png'),head,(255,255,255),512,512)
    print('done')

def fade_lower(rows,W,H,ch,y_start,y_end,factor):
    for y in range(y_start,min(H,y_end)):
        t=(y-y_start)/(y_end-y_start); m=1-t*(1-factor)
        for x in range(W): rows[y][x*ch+3]=int(rows[y][x*ch+3]*m)
    for y in range(y_end,H):
        for x in range(W): rows[y][x*ch+3]=int(rows[y][x*ch+3]*factor)

if __name__=='__main__': main()
