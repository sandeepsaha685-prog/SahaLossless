module.exports = (req, res) => {
  res.setHeader("Content-Type", "application/json");

  res.status(200).json({
    id: "in.sahalossless.addon",
    name: "Saha Lossless",
    version: "1.0.0",
    description: "Public FLAC music catalogue",
    resources: ["search", "stream"],
    allowDownloads: 0
  });
};
