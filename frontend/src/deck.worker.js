import { unzipSync } from "fflate";

self.onmessage = async ({ data: file }) => {
  try {
    if (!file || file.size > 50 * 1024 ** 2) throw Error("Choose a PPTX file no larger than 50 MB");
    let total = 0,
      count = 0;
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => {
        if (++count > 1200) throw Error("Presentation contains too many archive entries");
        if (entry.name.startsWith("/") || entry.name.includes("\\") || entry.name.split("/").includes(".."))
          throw Error("Presentation contains an unsafe archive path");
        if (
          !/^ppt\/(presentation\.xml|slides\/(slide\d+\.xml|_rels\/slide\d+\.xml\.rels)|media\/[^/]+\.(jpe?g|png|webp))$/i.test(
            entry.name,
          )
        )
          return false;
        total += entry.originalSize;
        if (total > 100 * 1024 ** 2 || entry.originalSize > 16 * 1024 ** 2)
          throw Error("Presentation expands beyond import limits");
        return true;
      },
    });
    self.postMessage({ entries }, [...new Set(Object.values(entries).map((a) => a.buffer))]);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
