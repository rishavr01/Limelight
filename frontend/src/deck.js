const elements = (node, name) => Array.from(node?.getElementsByTagNameNS("*", name) || []);
const first = (node, name) => elements(node, name)[0];
const attr = (node, name) => node?.getAttribute(name);
export function unpack(file) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./deck.worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(Error(data.error));
      else resolve(data.entries);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error("Cannot open PowerPoint"));
    };
    worker.postMessage(file);
  });
}
export function readSlides(files) {
  const xml = (key) => {
    if (!files[key]) return null;
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(files[key]), "application/xml");
    if (first(doc, "parsererror")) throw Error("Invalid slide XML");
    return doc;
  };
  const keys = Object.keys(files).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const pages = keys.filter((k) => /slide\d+\.xml$/.test(k));
  if (!pages.length) throw Error("No readable PowerPoint slides");
  const size = first(xml("ppt/presentation.xml"), "sldSz");
  const width = Number(attr(size, "cx")) || 12192000,
    height = Number(attr(size, "cy")) || 6858000;
  const images = keys
    .filter((k) => k.startsWith("ppt/media/"))
    .map((key) => {
      const name = key.split("/").pop();
      const file = new File([files[key]], name, {
        type: "image/" + name.split(".").pop().toLowerCase().replace(/^jpg$/, "jpeg"),
      });
      return { file, url: URL.createObjectURL(file), pages: [] };
    });
  const slides = pages.map((key, index) => {
    const doc = xml(key),
      rel = xml(key.replace("slides/", "slides/_rels/") + ".rels");
    const relationships = new Map(
      elements(rel, "Relationship")
        .filter((r) => attr(r, "TargetMode") !== "External")
        .map((r) => [attr(r, "Id"), attr(r, "Target")?.split("/").pop()]),
    );
    const boxes = elements(doc, "spTree")
      .flatMap((tree) => Array.from(tree.children))
      .map((node) => {
        const transform = first(node, "xfrm"),
          offset = first(transform, "off"),
          extent = first(transform, "ext");
        const blip = first(node, "blip"),
          rid = Array.from(blip?.attributes || []).find((a) => a.localName === "embed")?.value;
        const image = images.find((i) => i.file.name === relationships.get(rid));
        if (image) image.pages.push(index + 1);
        const text = elements(node, "t")
          .map((n) => n.textContent)
          .join(" ");
        if (!extent || (!image && !text)) return null;
        return {
          url: image?.url,
          text,
          style: {
            position: "absolute",
            left: (100 * Number(attr(offset, "x"))) / width + "%",
            top: (100 * Number(attr(offset, "y"))) / height + "%",
            width: (100 * Number(attr(extent, "cx"))) / width + "%",
            height: (100 * Number(attr(extent, "cy"))) / height + "%",
            overflow: "hidden",
            fontSize: "clamp(8px,1vw,16px)",
            objectFit: "contain",
          },
        };
      })
      .filter(Boolean);
    return {
      ratio: width / height,
      boxes,
      value: elements(doc, "t")
        .map((n) => n.textContent)
        .join(" "),
    };
  });
  return { images, slides };
}
export const sensitive =
  /\b(?:pan|turnover|aadhaar|gps|longitude|latitude|bank account|gstin|[a-z]{5}\d{4}[a-z])\b|[+-]?\d{1,3}\.\d{4,}[,\s]+[+-]?\d{1,3}\.\d{4,}/i;
