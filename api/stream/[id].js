const { parseFlacHeader } = require("../../lib/flac");

const ALLOWED_LICENSES = [
  "creativecommons.org/publicdomain/zero/",
  "creativecommons.org/publicdomain/mark/",
  "creativecommons.org/licenses/publicdomain/",
  "creativecommons.org/licenses/by/",
  "creativecommons.org/licenses/by-sa/"
];

const decodeText = (value) => {
  if (Array.isArray(value)) return value.map(decodeText);
  if (typeof value !== "string") return value;

  if (!/[ÃÂâ€]/.test(value)) return value;

  const decoded = Buffer.from(value, "latin1").toString("utf8");
  return decoded.includes("\uFFFD") ? value : decoded;
};

const getText = (value) => {
  if (Array.isArray(value)) return value.map(decodeText).join(", ");
  if (typeof value === "string") return decodeText(value);
  return "";
};

async function getFlacInfo(url) {
  try {
    const response = await fetch(url, {
      headers: { Range: "bytes=0-65535" },
      signal: AbortSignal.timeout(8000)
    });

    if (response.status !== 206) {
      await response.body?.cancel();
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());

    if (buffer.length > 65536) return null;

    return parseFlacHeader(buffer);
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  try {
    const id = req.query.id;

    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      return res.status(400).json({
        error: "Invalid item ID"
      });
    }

    const response = await fetch(
      `https://archive.org/metadata/${encodeURIComponent(id)}`
    );

    if (!response.ok) {
      throw new Error("Metadata unavailable");
    }

    const data = await response.json();
    const meta = data.metadata || {};
    const licenseURL = String(meta.licenseurl || "").toLowerCase();

    const permitted = ALLOWED_LICENSES.some(
      allowed => licenseURL.includes(allowed)
    );

    if (!permitted) {
      return res.status(403).json({
        error: "No verified permitted license"
      });
    }

    const flac = (data.files || []).find(file =>
      file.name &&
      file.name.toLowerCase().endsWith(".flac") &&
      file.private !== true &&
      file.private !== "true"
    );

    if (!flac) {
      return res.status(404).json({
        error: "FLAC file not found"
      });
    }

    const streamURL =
      `https://archive.org/download/${encodeURIComponent(id)}/${flac.name
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;

    const info = await getFlacInfo(streamURL);

    const title = getText(meta.title) || "Unknown Title";
    const artist = getText(meta.creator) || "Unknown Artist";

    return res.status(200).json({
      url: streamURL,
      format: "flac",
      codec: "FLAC",
      sampleRate: info?.sampleRate ?? null,
      bitDepth: info?.bitDepth ?? null,
      channels: info?.channels ?? null,
      duration: info?.duration ?? null,
      sourceQuality: "unverified",
      audioQuality: info
        ? `FLAC · ${info.bitDepth}-bit / ${info.sampleRate} Hz · source unverified`
        : "FLAC · metadata unavailable · source unverified",
      title,
      artist,
      licenseURL: meta.licenseurl,
      rights: getText(meta.rights),
      attribution: `${artist} — ${title} — ${meta.licenseurl}`
    });

  } catch (error) {
    return res.status(500).json({
      error: "Unable to resolve FLAC stream"
    });
  }
};
