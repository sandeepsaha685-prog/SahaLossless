function parseFlacHeader(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 42) {
    throw new Error("Invalid or incomplete FLAC header");
  }

  if (buffer.toString("ascii", 0, 4) !== "fLaC") {
    throw new Error("Not a FLAC file");
  }

  let offset = 4;
  let streamInfo = null;

  while (offset + 4 <= buffer.length) {
    const header = buffer[offset];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLength = buffer.readUIntBE(offset + 1, 3);

    offset += 4;

    if (offset + blockLength > buffer.length) {
      throw new Error("Incomplete FLAC metadata block");
    }

    if (blockType === 0) {
      if (blockLength !== 34) {
        throw new Error("Invalid FLAC STREAMINFO block");
      }

      streamInfo = buffer.subarray(offset, offset + 34);
      break;
    }

    offset += blockLength;

    if (isLast) break;
  }

  if (!streamInfo) {
    throw new Error("FLAC STREAMINFO not found");
  }

  const packed = streamInfo.readBigUInt64BE(10);

  const sampleRate = Number((packed >> 44n) & 0xfffffn);
  const channels = Number((packed >> 41n) & 0x7n) + 1;
  const bitDepth = Number((packed >> 36n) & 0x1fn) + 1;
  const totalSamples = Number(packed & 0xfffffffffn);

  if (!sampleRate || !totalSamples) {
    throw new Error("Invalid FLAC audio information");
  }

  return {
    codec: "FLAC",
    sampleRate,
    bitDepth,
    channels,
    duration: Number((totalSamples / sampleRate).toFixed(2)),
    sourceQuality: "unverified"
  };
}

module.exports = { parseFlacHeader };
