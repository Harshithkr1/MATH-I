import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function crc32(buf) {
  let c = ~0 >>> 0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (~c) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

// Content stays inside the 80% maskable safe zone on a full-bleed background.
function png(size) {
  const sig = Buffer.from([137,80,78,71,13,10,26,10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8]=8; ihdr[9]=2; // 8-bit RGB
  const bg = [31,106,90];      // #1f6a5a
  const fg = [246,244,239];    // #f6f4ef
  const ink = [31,29,26];      // #1f1d1a
  const rows = [];
  for (let y=0; y<size; y++) {
    const row = Buffer.alloc(1 + size*3); // filter 0
    for (let x=0; x<size; x++) {
      const innerPad = Math.round(size*0.18);
      const inCard = x>=innerPad && x<size-innerPad && y>=Math.round(size*0.28) && y<size-Math.round(size*0.28);
      // simple "f(x)" bars
      const cx = x/size, cy = y/size;
      const inText = (
        (cx>0.35 && cx<0.42 && cy>0.42 && cy<0.66) || // f vertical
        (cx>0.35 && cx<0.52 && cy>0.42 && cy<0.46) || // f top
        (cx>0.35 && cx<0.48 && cy>0.52 && cy<0.56) || // f mid
        (cx>0.50 && cx<0.54 && cy>0.46 && cy<0.66) || // ( 
        (cx>0.62 && cx<0.66 && cy>0.46 && cy<0.66) || // )
        (cx>0.54 && cx<0.62 && cy>0.54 && cy<0.58)    // x bar
      );
      const c = inText ? ink : (inCard ? fg : bg);
      const i = 1 + x*3; row[i]=c[0]; row[i+1]=c[1]; row[i+2]=c[2];
    }
    rows.push(row);
  }
  const raw = Buffer.concat(rows);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

writeFileSync('public/pwa-192x192.png', png(192));
writeFileSync('public/pwa-512x512.png', png(512));
writeFileSync('public/pwa-maskable-512x512.png', png(512));
console.log('generated icons');
