"""Zephyr 最终 Logo — 基于即梦 7013 白底黑线稿，确定性处理，不重画任何一笔。

管线：
  1. 去水印：两处浅灰描边字（AI生成 / 即梦AI）在限定框内按亮度刷白，黑线不动。
  2. 淡化衣领：下半部实心黑块用 alpha 渐隐压成虚影，保住下巴与发丝。
  3. 反色为白线稿：RGB 恒白，alpha = 255 - 原亮度 → 透明底白线，适配深色 UI。
     同时产出黑线稿版（RGB 恒黑）供浅色背景用。
  4. 居中裁切、留安全边距、缩放 512，导出多尺寸 ICO + 合成预览。
纯标准库，可重跑。
"""
import os, struct, zlib

SRC = r"C:\Users\voxhu\Downloads\jimeng-2026-12-18-7013-Redraw the girl from @图片1 (identity refe....png"
OUT = r"C:\_Dev\Win\steam-vault\brand"

# 水印框（左,上,右,下）—— 只刷框内亮度>200 的浅灰像素
WM_BOXES = [
    (35, 35, 425, 210),      # 左上 AI生成
    (1640, 1820, 2035, 2020), # 右下 即梦AI
]
WM_LUM_MIN = 200

# 衣领渐隐：从 y=1245 起压到 y=1480 基本消失
COLLAR_START, COLLAR_END, COLLAR_FLOOR = 1235, 1450, 0.0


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
            b = prev[i]
            c = prev[i-ch] if i >= ch else 0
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


def remove_watermarks(W, H, rows):
    n = 0
    for (x0, y0, x1, y1) in WM_BOXES:
        for y in range(y0, min(y1, H)):
            r = rows[y]
            for x in range(x0, min(x1, W)):
                i = x*3
                lum = (r[i] + r[i+1] + r[i+2]) // 3
                if lum > WM_LUM_MIN:
                    r[i] = r[i+1] = r[i+2] = 255; n += 1
    print('watermark px cleared:', n)


def collar_factor(y):
    if y <= COLLAR_START: return 1.0
    if y >= COLLAR_END: return COLLAR_FLOOR
    t = (y - COLLAR_START) / (COLLAR_END - COLLAR_START)
    return 1.0 - t * (1.0 - COLLAR_FLOOR)


def build_alpha_rows(W, H, rows, ink_rgb):
    """ink_rgb: (255,255,255) 白线稿 / (0,0,0) 黑线稿。"""
    out = []
    for y in range(H):
        src = rows[y]; cf = collar_factor(y)
        row = bytearray(W*4)
        for x in range(W):
            i = x*3; o = x*4
            lum = (src[i] + src[i+1] + src[i+2]) // 3
            a = 255 - lum
            a = int(a * cf)
            row[o]   = ink_rgb[0]
            row[o+1] = ink_rgb[1]
            row[o+2] = ink_rgb[2]
            row[o+3] = a
        out.append(row)
    return out


def content_bbox(W, H, rgba_rows, thr=24):
    x0, y0, x1, y1 = W, H, -1, -1
    for y in range(H):
        r = rgba_rows[y]
        for x in range(W):
            if r[x*4+3] > thr:
                if x < x0: x0 = x
                if x > x1: x1 = x
                if y < y0: y0 = y
                if y > y1: y1 = y
    return x0, y0, x1+1, y1+1


def fit_square(W, H, rgba_rows, TN=512, margin=0.06):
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
    """ICO 容器，内含各尺寸 PNG（Vista+ 支持 PNG 压缩）。"""
    frames = []
    for s in sizes:
        # 最近邻下采样
        small = []
        for ty in range(s):
            row = bytearray(s*4)
            sy = ty*TN//s
            src = rgba_rows[sy]
            for tx in range(s):
                sx = tx*TN//s
                row[tx*4:tx*4+4] = src[sx*4:sx*4+4]
            small.append(row)
        # 编码为 PNG
        ro = bytearray()
        for r in small:
            ro.append(0); ro.extend(r)
        png = (b'\x89PNG\r\n\x1a\n'
               + chunk(b'IHDR', struct.pack('>IIBBBBB', s, s, 8, 6, 0, 0, 0))
               + chunk(b'IDAT', zlib.compress(bytes(ro), 9))
               + chunk(b'IEND', b''))
        frames.append((s, png))
    import io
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


def main():
    W, H, rows = read_png(SRC)
    print('source', W, H)
    remove_watermarks(W, H, rows)

    white_alpha = build_alpha_rows(W, H, rows, (255, 255, 255))
    black_alpha = build_alpha_rows(W, H, rows, (0, 0, 0))

    white = fit_square(W, H, white_alpha, 512)
    black = fit_square(W, H, black_alpha, 512)

    write_png(os.path.join(OUT, 'zephyr-white-512.png'), 512, 512, white)
    write_png(os.path.join(OUT, 'zephyr-black-512.png'), 512, 512, black)
    # ICO 用黑线稿：Windows 文件管理器/桌面多为浅色，白线稿会隐形。
    # 应用内深色 UI 再用白线稿 PNG（zephyr-white-512.png）。
    write_ico(os.path.join(OUT, 'zephyr.ico'), black, 512)

    deep = (9, 17, 20)      # Zephyr 深色极客绿底
    solid_preview(os.path.join(OUT, 'final-white-on-dark.png'), white, 512, deep)
    solid_preview(os.path.join(OUT, 'final-black-on-light.png'), black, 512, (255, 255, 255))
    solid_preview(os.path.join(OUT, 'final-white-on-light.png'), white, 512, (240, 244, 242))
    print('done ->', OUT)


if __name__ == '__main__':
    main()
