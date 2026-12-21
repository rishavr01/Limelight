import React, { useState } from "react";
import { zipSync, strToU8 } from "fflate";

export function Downloads({ rows, title, site, logo, total }) {
  const [note, setNote] = useState("");
  async function pdf() {
    setNote("Preparing PDF…");
    try {
      const { download } = await import("./pdf");
      const missing = await download(rows, title, site, logo, total);
      setNote(missing ? missing + " images could not be included" : "");
    } catch {
      setNote("PDF failed. Use Print to save a copy.");
    }
  }
  function save(excel) {
    const data = [Object.keys(rows[0]), ...rows.map(Object.values)];
    // XML 1.0 excludes these control characters from spreadsheet cells.
    // eslint-disable-next-line no-control-regex
    const clean = (v) => String(v ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
    const xml = (v) => clean(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const ns = "http://schemas.openxmlformats.org/";
    const rel = (type, path) =>
      strToU8(
        `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${ns}officeDocument/2006/relationships/${type}" Target="${path}"/></Relationships>`,
      );
    const file = excel
      ? zipSync({
          "[Content_Types].xml": strToU8(
            `<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/sheet.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
          ),
          "_rels/.rels": rel("officeDocument", "xl/workbook.xml"),
          "xl/workbook.xml": strToU8(
            `<workbook xmlns="${ns}spreadsheetml/2006/main" xmlns:r="${ns}officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>`,
          ),
          "xl/_rels/workbook.xml.rels": rel("worksheet", "sheet.xml"),
          "xl/sheet.xml": strToU8(
            `<worksheet xmlns="${ns}spreadsheetml/2006/main"><sheetData>${data.map((row) => "<row>" + row.map((v) => '<c t="inlineStr"><is><t>' + xml(v) + "</t></is></c>").join("") + "</row>").join("")}</sheetData></worksheet>`,
          ),
        })
      : "\ufeff" +
        data
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  clean(v)
                    .replace(/^(?=\s*[+=@-])/, "'")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\r\n");
    const a = document.createElement("a");
    a.download = title + (excel ? ".xlsx" : ".csv");
    a.href = URL.createObjectURL(new Blob([file]));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return rows.length > 0 ? (
    <div className="tools">
      <button onClick={() => save(false)}>CSV</button>
      <button onClick={() => save(true)}>Excel</button>
      <button disabled={note === "Preparing PDF…"} onClick={pdf}>
        Download PDF
      </button>
      <button onClick={() => window.print()}>Print</button>
      <span>{note}</span>
    </div>
  ) : null;
}
