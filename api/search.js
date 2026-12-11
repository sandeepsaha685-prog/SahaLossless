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

module.exports = async (req, res) => {
  try {
    const query = String(req.query.q || "").trim();

    if (!query) {
      return res.status(400).json({
        tracks: [],
        error: "Search query is required"
      });
    }

    const searchURL =
      "https://archive.org/advancedsearch.php?" +
      new URLSearchParams({
        q: `(${query}) AND mediatype:audio`,
        fl: "identifier,title,creator",
        rows: "15",
        page: "1",
        output: "json"
      });

    const searchResponse = await fetch(searchURL);

    if (!searchResponse.ok) {
      throw new Error("Archive search failed");
    }

    const searchData = await searchResponse.json();
    const items = searchData.response?.docs || [];

    const checked = await Promise.all(
      items.map(async (item) => {
        try {
          const response = await fetch(
            `https://archive.org/metadata/${encodeURIComponent(item.identifier)}`
          );

          if (!response.ok) return null;

          const data = await response.json();
          const meta = data.metadata || {};

          const licenseURL = String(meta.licenseurl || "").toLowerCase();

          const permitted = ALLOWED_LICENSES.some(
            allowed => licenseURL.includes(allowed)
          );

          if (!permitted) return null;

          const flac = (data.files || []).find(file =>
            file.name &&
            file.name.toLowerCase().endsWith(".flac") &&
            file.private !== true &&
            file.private !== "true"
          );

          if (!flac) return null;

          const title = getText(meta.title || item.title) || "Unknown Title";
          const artist = getText(meta.creator || item.creator) || "Unknown Artist";
          const rights = getText(meta.rights);

          return {
            id: item.identifier,
            title,
            artist,
            format: "flac",
            audioQuality: "FLAC · source quality unverified",
            licenseURL: meta.licenseurl,
            rights,
            attribution: `${artist} — ${title} — ${meta.licenseurl}`
          };
        } catch {
          return null;
        }
      })
    );

    return res.status(200).json({
      tracks: checked.filter(Boolean)
    });

  } catch (error) {
    return res.status(500).json({
      tracks: [],
      error: "Music search failed"
    });
  }
};
