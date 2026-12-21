const path = require("node:path");
const fs = require("node:fs");

// Only Vite's public hashed assets have precompressed siblings.
module.exports = function compressedAssets(dist) {
  return (req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method) || !/^\/assets\/[\w.-]+\.(js|css)$/.test(req.path)) return next();
    res.vary("Accept-Encoding");
    if (req.headers.range || !req.headers["accept-encoding"] || !req.acceptsEncodings("gzip")) return next();
    const file = path.join(dist, req.path + ".gz");
    fs.stat(file, (error, entry) => {
      if (error || !entry.isFile()) return next();
      res.type(path.extname(req.path)).set("Content-Encoding", "gzip");
      res.sendFile(file);
    });
  };
};
