import { unzipSync } from "fflate";

self.onmessage = async ({ data: file }) => {
  try {
    if (file.size > 200 * 1024 ** 2) throw Error("Presentation exceeds 200 MB");
    let total = 0,
      count = 0;
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => {
        if (
          !/^ppt\/(presentation\.xml|slides\/(slide\d+\.xml|_rels\/slide\d+\.xml\.rels)|media\/[^/]+\.(jpe?g|png|webp))$/i.test(
            entry.name,
          )
        )
          return false;
        total += entry.originalSize;
        if (++count > 4000 || total > 250 * 1024 ** 2 || entry.originalSize > 32 * 1024 ** 2)
          throw Error("Presentation expands beyond import limits");
        return true;
      },
    });
    self.postMessage({ entries }, [...new Set(Object.values(entries).map((a) => a.buffer))]);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
