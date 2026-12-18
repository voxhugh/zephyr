"""解决头重脚轻：补肩部剪影 / 圆角方衬底。不改头发一根线。"""
import os, sys, struct, zlib
sys.path.insert(0, r"C:\_Dev\Win\steam-vault\brand")
from build_brand import read_png, write_png, build_alpha_rows, fit_square, solid_preview, chunk

SRC = r"C:\Users\voxhu\Downloads\黑白忧郁短发侧脸肖像.png"
OUT = r"C:\_Dev\Win\steam-vault\brand\candidates"
os.makedirs(OUT, exist_ok=True)


def shoulder_top(x, W):
    """肩部剪影上边界：领口处高，向两侧缓降。"""
    pts = [(0, 1218), (150, 1188), (350, 1162), (533, 1150),
           (700, 1150), (938, 1158), (1100, 1182), (W, 1218)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= x <= x1:
            t = (x - x0) / (x1 - x0)
            return int(y0 + (y1 - y0) * t)
    return 1218


def add_shoulder(rgba_rows, W, H, ink):
    """在肩部上边界以下填实心墨色，形成宽肩基座。"""
    for y in range(H):
        row = rgba_rows[y]
        for x in range(W):
            if y >= shoulder_top(x, W):
                o = x * 4
                row[o] = ink[0]; row[o+1] = ink[1]; row[o+2] = ink[2]; row[o+3] = 255


def squircle_plate(W, H, color, pad_frac=0.035, radius_frac=0.22):
    """圆角方形衬底 RGBA 画布。"""
    pad = int(W * pad_frac)
    x0, y0, x1, y1 = pad, pad, W - pad, H - pad
    r = int((x1 - x0) * radius_frac)
    bg = []
    for y in range(H):
        row = bytearray(W * 4)
        for x in range(W):
            if x0 <= x <= x1 and y0 <= y <= y1:
                # 圆角：四角圆内判定
                cx = min(max(x, x0 + r), x1 - r)
                cy = min(max(y, y0 + r), y1 - r)
                dx, dy = x - cx, y - cy
                if dx * dx + dy * dy <= r * r:
                    o = x * 4
                    row[o] = color[0]; row[o+1] = color[1]; row[o+2] = color[2]; row[o+3] = 255
        bg.append(row)
    return bg


def overlay(bg, fg):
    """前景 fg 叠到背景 bg 上（简单 alpha 合成）。"""
    out = []
    for y in range(len(bg)):
        b, f = bg[y], fg[y]
        row = bytearray(len(b))
        for x in range(len(b) // 4):
            o = x * 4
            a = f[o+3] / 255.0
            ba = b[o+3] / 255.0
            for c in range(3):
                row[o+c] = int(f[o+c] * a + b[o+c] * ba * (1 - a))
            row[o+3] = int(255 * (a + ba * (1 - a)))
        out.append(row)
    return out


def main():
    W, H, rows = read_png(SRC)
    print('source', W, H)

    # 方案 A：补肩部剪影
    wA = build_alpha_rows(W, H, rows, (255, 255, 255))
    bA = build_alpha_rows(W, H, rows, (0, 0, 0))
    add_shoulder(wA, W, H, (255, 255, 255))
    add_shoulder(bA, W, H, (0, 0, 0))
    Awhite = fit_square(W, H, wA, 512)
    Ablack = fit_square(W, H, bA, 512)
    solid_preview(os.path.join(OUT, 'A-shoulder-dark.png'), Awhite, 512, (9, 17, 20))
    solid_preview(os.path.join(OUT, 'A-shoulder-light.png'), Ablack, 512, (255, 255, 255))

    # 方案 B：圆角方衬底（深色）+ 白线稿
    plate = squircle_plate(W, H, (14, 24, 21))
    Bwhite = overlay(plate, build_alpha_rows(W, H, rows, (255, 255, 255)))
    Bf = fit_square(W, H, Bwhite, 512)
    solid_preview(os.path.join(OUT, 'B-plate-dark.png'), Bf, 512, (9, 17, 20))
    solid_preview(os.path.join(OUT, 'B-plate-light.png'), Bf, 512, (240, 244, 242))

    print('done ->', OUT)


if __name__ == '__main__':
    main()
