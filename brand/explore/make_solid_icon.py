"""target.png（白底黑块满构图）→ 不透明 512 PNG + 多尺寸 ICO。
纯标准库，复用 build_brand.py 编解码。"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import build_brand as b

HERE = os.path.dirname(os.path.abspath(__file__))
FINAL = os.path.join(os.path.dirname(HERE), 'final')
SRC = r'C:\Users\voxhu\Downloads\target2.png'
W, H, rows = b.read_png(SRC)
print('src', W, H)

# 原图保留 RGB，alpha 全 255（不透明白底）
rgba = []
for y in range(H):
    row = bytearray(W * 4)
    for x in range(W):
        i = x * 3; o = x * 4
        row[o] = rows[y][i]; row[o+1] = rows[y][i+1]; row[o+2] = rows[y][i+2]; row[o+3] = 255
    rgba.append(row)

# 满构图直接缩放到 512（margin=0）
solid = b.fit_square(W, H, rgba, 512, 0)
b.write_png(os.path.join(FINAL, 'zephyr-solid-512.png'), 512, 512, solid)
b.write_ico(os.path.join(FINAL, 'zephyr-solid.ico'), solid, 512)
print('done ->', FINAL)
