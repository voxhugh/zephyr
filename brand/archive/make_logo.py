"""确定性 logo 处理：从源 PNG 居中裁切、缩放、导出透明 PNG 与多尺寸 ICO。
源图是透明底 + 白头发 + 黑线条/阴影的双色结构，RGB 与 alpha 全部原样保留，
只改画布位置与尺寸，不做 AIGC、不改颜色、不改线条。
仅用 Python 标准库。
"""
import struct, zlib, os

SRC = r"C:\Users\voxhu\Downloads\黑白漫画风忧郁少女头像.png"
OUT = r"C:\_Dev\Win\steam-vault\brand"


def read_png(path):
    data = open(path, 'rb').read()
    pos = 8; idat = b''; W = H = bd = ct = None
    while pos < len(data):
        ln = struct.unpack('>I', data[pos:pos+4])[0]
        typ = data[pos+4:pos+8]; body = data[pos+8:pos+8+ln]
        if typ == b'IHDR':
            W, H, bd, ct, comp, filt, inter = struct.unpack('>IIBBBBB', body)
        elif typ == b'IDAT':
            idat += body
        pos += 12 + ln
    raw = zlib.decompress(idat)
    ch = {0: 1, 2: 3, 4: 2, 6: 4}[ct]
    stride = W * ch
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
    return W, H, ch, rows


def alpha_bbox(rows, W, H, ch, thresh=8):
    """按 alpha 找内容边界（源图背景 alpha=0）。"""
    minx, miny, maxx, maxy = W, H, -1, -1
    aidx = 3 if ch == 4 else 0
    for y in range(H):
        row = rows[y]
        for x in range(W):
            if row[x*ch+aidx] > thresh:
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
    return minx, miny, maxx, maxy


def crop_center(rows, bbox, W, H, ch, TN, margin=0.06):
    """按 bbox 居中裁成正方形并缩放到 TN，保留 RGBA 原值。"""
    minx, miny, maxx, maxy = bbox
    bw, bh = maxx-minx+1, maxy-miny+1
    side = int(max(bw, bh) * (1 + 2*margin))
    cx, cy = (minx+maxx)//2, (miny+maxy)//2
    x0, y0 = cx - side//2, cy - side//2
    out = []
    for ty in range(TN):
        row = bytearray(TN*ch)
        sy = y0 + ty*side/TN
        for tx in range(TN):
            sx = x0 + tx*side/TN
            ix, iy = int(sx), int(sy)
            o = tx*ch
            if 0 <= iy < H and 0 <= ix < W:
                src = rows[iy]
                si = ix*ch
                row[o:o+ch] = src[si:si+ch]
            # 越界保持 0,0,0,0（透明）
        out.append(row)
    return out, (x0, y0, side)


def write_png(path, W, H, rows_rgba):
    def chunk(t, b):
        return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t+b) & 0xffffffff)
    raw = bytearray()
    for r in rows_rgba:
        raw.append(0); raw.extend(r)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
           + chunk(b'IEND', b''))
    open(path, 'wb').write(png)


def solid_preview(path, fg_rows, bg, W, H):
    out = []
    for y in range(H):
        fg = fg_rows[y]
        row = bytearray(W*3)
        for x in range(W):
            a = fg[x*4+3]/255.0
            o = x*3
            row[o]   = int(fg[x*4]*a + bg[0]*(1-a))
            row[o+1] = int(fg[x*4+1]*a + bg[1]*(1-a))
            row[o+2] = int(fg[x*4+2]*a + bg[2]*(1-a))
        out.append(row)
    def chunk(t, b):
        return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t+b) & 0xffffffff)
    raw = bytearray()
    for r in out:
        raw.append(0); raw.extend(r)
    png = (b'\x89PNG\r\n\x1a\n'
           + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0))
           + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
           + chunk(b'IEND', b''))
    open(path, 'wb').write(png)


def write_ico(path, png_by_size):
    """把多个尺寸的 PNG 打包成 ICO（Vista+ 支持 PNG 压缩条目）。"""
    entries = []
    offset = 6 + 16*len(png_by_size)
    for size, blob in png_by_size:
        entries.append((size, blob, offset))
        offset += len(blob)
    header = struct.pack('<HHH', 0, 1, len(entries))
    out = bytearray(header)
    for size, blob, off in entries:
        s = 0 if size == 256 else size
        out += struct.pack('<BBBBHHII', s, s, 0, 0, 1, 32, len(blob), off)
    for size, blob, off in entries:
        out += blob
    open(path, 'wb').write(bytes(out))


def main():
    W, H, ch, rows = read_png(SRC)
    print('source', W, H, 'channels', ch)
    bbox = alpha_bbox(rows, W, H, ch)
    print('alpha bbox', bbox)

    base256, geom = crop_center(rows, bbox, W, H, ch, 256)
    print('crop', geom, '-> 256')

    write_png(os.path.join(OUT, 'zephyr-logo-512.png'), 512, 512,
              crop_center(rows, bbox, W, H, ch, 512)[0])
    write_png(os.path.join(OUT, 'zephyr-logo-256.png'), 256, 256, base256)
    print('wrote transparent PNGs')

    # 预览：叠到深色 / 浅色背景
    solid_preview(os.path.join(OUT, 'preview-dark.png'), base256, (12, 16, 22), 256, 256)
    solid_preview(os.path.join(OUT, 'preview-light.png'), base256, (255, 255, 255), 256, 256)
    print('wrote previews')

    # ICO 多尺寸
    sizes = [16, 24, 32, 48, 64, 128, 256]
    blobs = []
    for s in sizes:
        rs, _ = crop_center(rows, bbox, W, H, ch, s)
        # 生成单尺寸 PNG 字节
        def chunk(t, b):
            return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t+b) & 0xffffffff)
        raw = bytearray()
        for r in rs:
            raw.append(0); raw.extend(r)
        blob = (b'\x89PNG\r\n\x1a\n'
                + chunk(b'IHDR', struct.pack('>IIBBBBB', s, s, 8, 6, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(raw), 9))
                + chunk(b'IEND', b''))
        blobs.append((s, blob))
    write_ico(os.path.join(OUT, 'zephyr.ico'), blobs)
    print('wrote zephyr.ico sizes', sizes)


if __name__ == '__main__':
    main()
