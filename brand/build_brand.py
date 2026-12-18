"""Zephyr 最终品牌素材生成器 — 基于「黑白忧郁短发侧脸肖像.png」。

确定性处理，不重画任何一笔：
  主 logo（透明底）：收紧裁切到小高领下沿，头部撑满画面，解决头重脚轻。
    白线稿（深色 UI）/ 黑线稿（浅色场景 + ICO）。
  App icon：圆角方衬底 + 白线稿，标准 app icon 形状。
  附深浅合成预览。
纯标准库，可重跑。
"""
import os, struct, zlib, io

SRC = r"C:\Users\voxhu\Downloads\黑白忧郁短发侧脸肖像.png"
OUT = r"C:\_Dev\Win\steam-vault\brand\final"
os.makedirs(OUT, exist_ok=True)

# 主 logo 裁切下沿：下巴 + 小高领，去掉下方空白肩线
CROP_BOTTOM = 1175


def read_png(path):
    d = open(path, 'rb').read()
    assert d[:8] == b'\x89PNG\r\n\x1a\n'
    pos = 8; idat = b''; W = H = bd = ct = None
    while pos < len(d):
        ln = struct.unpack('>I', d[pos:pos+4])[0]
        typ = d[pos+4:pos+8]; body = d[pos+8:pos+8+ln]
        if typ == b'IHDR':
            W, H, bd, ct, _, _, inter = struct.unpack('>IIBBBBB', body)
            assert bd == 8 and inter == 0 and ct == 2, (bd, ct, inter)
        elif typ == b'IDAT':
            idat += body
        pos += 12 + ln
    raw = zlib.decompress(idat); ch = 3; stride = W * ch
    rows = []; prev = bytearray(stride); p = 0
    for y in range(H):
        f = raw[p]; p += 1
        line = bytearray(raw[p:p+stride]); p += stride
        for i in range(stride):
            a = line[i-ch] if i >= ch else 0
            b = prev[i]; c = prev[i-ch] if i >= ch else 0
            if f == 1: line[i] = (line[i] + a) & 0xff
            elif f == 2: line[i] = (line[i] + b) & 0xff
            elif f == 3: line[i] = (line[i] + ((a+b)//2)) & 0xff
            elif f == 4:
                pa = abs(b-c); pb = abs(a-c); pc = abs(a+b-2*c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                line[i] = (line[i] + pr) & 0xff
        rows.append(line); prev = line
    return W, H, rows


def chunk(t, b):
    return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t+b) & 0xffffffff)


def write_png(path, W, H, rgba_rows):
    ro = bytearray()
    for r in rgba_rows:
        ro.append(0); ro.extend(r)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(bytes(ro), 9))
           + chunk(b'IEND', b''))
    open(path, 'wb').write(png)


def build_alpha_rows(W, H, rows, ink_rgb):
    out = []
    for y in range(H):
        src = rows[y]; row = bytearray(W*4)
        for x in range(W):
            i = x*3; o = x*4
            lum = (src[i] + src[i+1] + src[i+2]) // 3
            a = 255 - lum
            a = 0 if a < 8 else a
            row[o] = ink_rgb[0]; row[o+1] = ink_rgb[1]; row[o+2] = ink_rgb[2]; row[o+3] = a
        out.append(row)
    return out


def content_bbox(W, H, rgba_rows, thr=20):
    x0, y0, x1, y1 = W, H, -1, -1
    for y in range(H):
        r = rgba_rows[y]
        for x in range(W):
            if r[x*4+3] > thr:
                x0 = min(x0, x); x1 = max(x1, x)
                y0 = min(y0, y); y1 = max(y1, y)
    return x0, y0, x1+1, y1+1


def fit_square(W, H, rgba_rows, TN=512, margin=0.045):
    x0, y0, x1, y1 = content_bbox(W, H, rgba_rows)
    bw, bh = x1-x0, y1-y0
    side = int(max(bw, bh) * (1 + margin*2))
    ox = (side - bw)//2; oy = (side - bh)//2
    out = []
    for ty in range(TN):
        row = bytearray(TN*4)
        for tx in range(TN):
            sx = x0 - ox + tx*side/TN
            sy = y0 - oy + ty*side/TN
            ix, iy = int(sx), int(sy)
            o = tx*4
            if 0 <= ix < W and 0 <= iy < H:
                row[o:o+4] = rgba_rows[iy][ix*4:ix*4+4]
        out.append(row)
    return out


def solid_preview(path, rgba_rows, TN, bg):
    ro = bytearray()
    for r in rgba_rows:
        line = bytearray(TN*3)
        for x in range(TN):
            a = r[x*4+3] / 255.0
            for c in range(3):
                line[x*3+c] = int(r[x*4+c]*a + bg[c]*(1-a))
        ro.append(0); ro.extend(line)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', TN, TN, 8, 2, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(bytes(ro), 9))
           + chunk(b'IEND', b''))
    open(path, 'wb').write(png)


def write_ico(path, rgba_rows, TN, sizes=(16,24,32,48,64,128,256)):
    frames = []
    for s in sizes:
        small = []
        for ty in range(s):
            row = bytearray(s*4); src = rgba_rows[ty*TN//s]
            for tx in range(s):
                row[tx*4:tx*4+4] = src[(tx*TN//s)*4:(tx*TN//s)*4+4]
            small.append(row)
        ro = bytearray()
        for r in small:
            ro.append(0); ro.extend(r)
        png = (b'\x89PNG\r\n\x1a\n'
               + chunk(b'IHDR', struct.pack('>IIBBBBB', s, s, 8, 6, 0, 0, 0))
               + chunk(b'IDAT', zlib.compress(bytes(ro), 9))
               + chunk(b'IEND', b''))
        frames.append((s, png))
    buf = io.BytesIO()
    buf.write(struct.pack('<HHH', 0, 1, len(frames)))
    offset = 6 + 16*len(frames)
    for s, png in frames:
        buf.write(struct.pack('<BBBBHHII', s if s < 256 else 0, s if s < 256 else 0,
                              0, 0, 1, 32, len(png), offset))
        offset += len(png)
    for s, png in frames:
        buf.write(png)
    open(path, 'wb').write(buf.getvalue())


def squircle_plate(W, H, color, pad_frac=0.035, radius_frac=0.22):
    pad = int(W*pad_frac); x0 = pad; y0 = pad; x1 = W-pad; y1 = H-pad
    r = int((x1-x0)*radius_frac); out = []
    for y in range(H):
        row = bytearray(W*4)
        for x in range(W):
            if x0 <= x <= x1 and y0 <= y <= y1:
                cx = min(max(x, x0+r), x1-r); cy = min(max(y, y0+r), y1-r)
                if (x-cx)**2 + (y-cy)**2 <= r*r:
                    o = x*4
                    row[o] = color[0]; row[o+1] = color[1]; row[o+2] = color[2]; row[o+3] = 255
        out.append(row)
    return out


def overlay(bg, fg):
    out = []
    for y in range(len(bg)):
        b, f = bg[y], fg[y]; row = bytearray(len(b))
        for x in range(len(b)//4):
            o = x*4; a = f[o+3]/255.0; ba = b[o+3]/255.0
            for c in range(3):
                row[o+c] = int(f[o+c]*a + b[o+c]*ba*(1-a))
            row[o+3] = int(255*(a + ba*(1-a)))
        out.append(row)
    return out


def main():
    W, H, rows = read_png(SRC)
    sub = rows[:CROP_BOTTOM]
    HH = CROP_BOTTOM
    print('source', W, H, '-> crop', W, HH)

    black = fit_square(W, HH, build_alpha_rows(W, HH, sub, (0, 0, 0)), 512)
    white = fit_square(W, HH, build_alpha_rows(W, HH, sub, (255, 255, 255)), 512)
    write_png(os.path.join(OUT, 'zephyr-black-512.png'), 512, 512, black)
    write_png(os.path.join(OUT, 'zephyr-white-512.png'), 512, 512, white)
    # 完整构图（含肩部）透明底线稿，用于「露出上半身」的紧凑品牌徽章
    full_black = fit_square(W, H, build_alpha_rows(W, H, rows, (0, 0, 0)), 512)
    full_white = fit_square(W, H, build_alpha_rows(W, H, rows, (255, 255, 255)), 512)
    write_png(os.path.join(OUT, 'zephyr-full-black-512.png'), 512, 512, full_black)
    write_png(os.path.join(OUT, 'zephyr-full-white-512.png'), 512, 512, full_white)
    write_ico(os.path.join(OUT, 'zephyr.ico'), black, 512)
    solid_preview(os.path.join(OUT, 'preview-dark.png'), white, 512, (9, 17, 20))
    solid_preview(os.path.join(OUT, 'preview-light.png'), black, 512, (255, 255, 255))

    # App icon：圆角方衬底 + 白线稿（用未裁切的完整构图）
    plate = squircle_plate(W, H, (14, 24, 21))
    icon = fit_square(W, H, overlay(plate, build_alpha_rows(W, H, rows, (255, 255, 255))), 512, 0.03)
    write_png(os.path.join(OUT, 'app-icon-512.png'), 512, 512, icon)
    solid_preview(os.path.join(OUT, 'app-icon-preview.png'), icon, 512, (9, 17, 20))
    # 系统图标 ICO：圆角方衬底版，供窗口/任务栏/安装包使用（透明线稿在深色任务栏会糊）
    write_ico(os.path.join(OUT, 'app-icon.ico'), icon, 512)
    print('done ->', OUT)


if __name__ == '__main__':
    main()
