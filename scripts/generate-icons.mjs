import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderMemoryaIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = [20, 33, 48, 255]; // #142130 deep academic navy
  const cream = [250, 248, 244, 255]; // #FAF8F4
  const teal = [90, 181, 175, 255]; // #5AB5AF
  const ochre = [224, 155, 75, 255]; // #E09B4B
  const borderBg = [250, 248, 244, 255];

  function setPixel(x, y, color) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    buf[idx] = color[0];
    buf[idx + 1] = color[1];
    buf[idx + 2] = color[2];
    buf[idx + 3] = color[3];
  }

  function fillRoundedRect(rx, ry, rw, rh, radius, color) {
    for (let y = ry; y < ry + rh; y += 1) {
      for (let x = rx; x < rx + rw; x += 1) {
        const dx = Math.max(rx + radius - x, 0, x - (rx + rw - 1 - radius));
        const dy = Math.max(ry + radius - y, 0, y - (ry + rh - 1 - radius));
        if (dx * dx + dy * dy <= radius * radius) {
          setPixel(x, y, color);
        }
      }
    }
  }

  function drawLine(x0, y0, x1, y1, thickness, color) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    const r = Math.max(1, Math.round(thickness / 2));
    for (let i = 0; i <= steps; i += 1) {
      const t = steps === 0 ? 0 : i / steps;
      const cx = Math.round(x0 + (x1 - x0) * t);
      const cy = Math.round(y0 + (y1 - y0) * t);
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (dx * dx + dy * dy <= r * r) {
            setPixel(cx + dx, cy + dy, color);
          }
        }
      }
    }
  }

  function fillCircle(cx, cy, radius, color) {
    for (let y = cy - radius; y <= cy + radius; y += 1) {
      for (let x = cx - radius; x <= cx + radius; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) {
          setPixel(x, y, color);
        }
      }
    }
  }

  // Base fill
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      setPixel(x, y, maskable ? bg : borderBg);
    }
  }

  if (!maskable) {
    const pad = Math.round(size * 0.04);
    fillRoundedRect(pad, pad, size - pad * 2, size - pad * 2, Math.round(size * 0.22), bg);
  }

  const s = size / 36;
  const stroke = Math.max(2, Math.round(1.8 * s));

  // Left and right open folio pages
  const left = 9 * s;
  const right = 27 * s;
  const mid = 18 * s;
  const top = 10.5 * s;
  const bottom = 24.5 * s;

  drawLine(left, top, mid, top, stroke, cream);
  drawLine(mid, top, right, top, stroke, cream);
  drawLine(left, top, left, bottom, stroke, cream);
  drawLine(right, top, right, bottom, stroke, cream);
  drawLine(mid, top + 0.5 * s, mid, bottom, stroke, cream);
  drawLine(left, bottom, mid, bottom, stroke, cream);
  drawLine(mid, bottom, right, bottom, stroke, cream);

  // Ascending memory line & warm ochre milestone dot
  drawLine(12 * s, 18.5 * s, 16 * s, 14.5 * s, stroke * 1.1, teal);
  drawLine(16 * s, 14.5 * s, 19.5 * s, 17 * s, stroke * 1.1, teal);
  drawLine(19.5 * s, 17 * s, 24 * s, 12.2 * s, stroke * 1.1, teal);
  fillCircle(Math.round(24 * s), Math.round(12.2 * s), Math.max(2, Math.round(1.9 * s)), ochre);

  return encodePng(size, size, buf);
}

const outDir = path.resolve(process.cwd(), "public/icons");
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, "icon-192.png"), renderMemoryaIcon(192, false));
fs.writeFileSync(path.join(outDir, "icon-512.png"), renderMemoryaIcon(512, false));
fs.writeFileSync(path.join(outDir, "icon-512-maskable.png"), renderMemoryaIcon(512, true));
fs.writeFileSync(path.join(outDir, "apple-touch-icon.png"), renderMemoryaIcon(180, true));

console.log("[OK] Generated MEMORYA PWA PNG icons in public/icons");
