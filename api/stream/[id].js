const ALLOWED_LICENSES = [
  "creativecommons.org/publicdomain/zero/",
  "creativecommons.org/publicdomain/mark/",
  "creativecommons.org/licenses/publicdomain/",
  "creativecommons.org/licenses/by/",
  "creativecommons.org/licenses/by-sa/"
];


const decodeText = (value) => {
  if (Array.isArray(value)) {
    return value.map(decodeText);
  }

  if (typeof value !== "string") return value;

  return Buffer.from(value, "latin1").toString("utf8");
};

const getText = (value) => {
  if (Array.isArray(value)) return value.map(decodeText).join(", ");
  if (typeof value === "string") return decodeText(value);
  return "";
};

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

    const title = getText(meta.title) || "Unknown Title";
    const artist = getText(meta.creator) || "Unknown Artist";

    return res.status(200).json({
      url: streamURL,
      format: "flac",
      codec: "flac",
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
