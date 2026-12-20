// A minimal MP4 writer for one H.264 video track, all samples in one chunk. Enough for a short
// share clip that X, phones and every browser play. The encoded frames come from WebCodecs.

export type Sample = { data: Uint8Array; key: boolean };

const enc = new TextEncoder();

function u32(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
}

function u16(n: number): Uint8Array {
  return new Uint8Array([(n >>> 8) & 255, n & 255]);
}

function zeros(n: number): Uint8Array {
  return new Uint8Array(n);
}

function cat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function box(type: string, ...body: Uint8Array[]): Uint8Array {
  const inner = cat(body);
  return cat([u32(inner.length + 8), enc.encode(type), inner]);
}

function full(type: string, version: number, flags: number, ...body: Uint8Array[]): Uint8Array {
  return box(type, new Uint8Array([version, (flags >>> 16) & 255, (flags >>> 8) & 255, flags & 255]), ...body);
}

const MATRIX = cat([u32(0x10000), u32(0), u32(0), u32(0), u32(0x10000), u32(0), u32(0), u32(0), u32(0x40000000)]);

/** The file: `avcC` is the decoder description WebCodecs gives with the first chunk. */
export function mp4(samples: Sample[], avcC: Uint8Array, width: number, height: number, fps: number): Blob {
  const timescale = fps * 1000;
  const delta = 1000;
  const duration = samples.length * delta;
  const ms = Math.round((samples.length / fps) * 1000);
  const ftyp = box("ftyp", enc.encode("isom"), u32(512), enc.encode("isomiso2avc1mp41"));

  const moov = (offset: number) =>
    box(
      "moov",
      full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(2)),
      box(
        "trak",
        full(
          "tkhd",
          0,
          3,
          u32(0),
          u32(0),
          u32(1),
          zeros(4),
          u32(ms),
          zeros(8),
          u16(0),
          u16(0),
          u16(0),
          zeros(2),
          MATRIX,
          u32(width << 16),
          u32(height << 16),
        ),
        box(
          "mdia",
          full("mdhd", 0, 0, u32(0), u32(0), u32(timescale), u32(duration), u16(0x55c4), u16(0)),
          full("hdlr", 0, 0, u32(0), enc.encode("vide"), zeros(12), enc.encode("VideoHandler\0")),
          box(
            "minf",
            full("vmhd", 0, 1, zeros(8)),
            box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))),
            box(
              "stbl",
              full(
                "stsd",
                0,
                0,
                u32(1),
                box(
                  "avc1",
                  zeros(6),
                  u16(1),
                  zeros(16),
                  u16(width),
                  u16(height),
                  u32(0x480000),
                  u32(0x480000),
                  zeros(4),
                  u16(1),
                  zeros(32),
                  u16(0x18),
                  u16(0xffff),
                  box("avcC", avcC),
                ),
              ),
              full("stts", 0, 0, u32(1), u32(samples.length), u32(delta)),
              full("stss", 0, 0, u32(samples.filter((s) => s.key).length), ...samples.flatMap((s, i) => (s.key ? [u32(i + 1)] : []))),
              full("stsc", 0, 0, u32(1), u32(1), u32(samples.length), u32(1)),
              full("stsz", 0, 0, u32(0), u32(samples.length), ...samples.map((s) => u32(s.data.length))),
              full("stco", 0, 0, u32(1), u32(offset)),
            ),
          ),
        ),
      ),
    );

  const head = ftyp.length + moov(0).length + 8;
  const data = cat(samples.map((s) => s.data));
  return new Blob([ftyp, moov(head), u32(data.length + 8), enc.encode("mdat"), data] as BlobPart[], { type: "video/mp4" });
}
