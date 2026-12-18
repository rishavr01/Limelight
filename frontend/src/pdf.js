import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";

async function raster(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const image = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1100 / Math.max(image.width, image.height));
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas;
}
export async function download(rows, title, site, logo, total) {
  const doc = new jsPDF({ orientation: site ? "portrait" : "landscape", compress: true });
  const width = doc.internal.pageSize.getWidth(),
    height = doc.internal.pageSize.getHeight();
  let missing = 0;
  function header() {
    doc.setTextColor("#842b3a").setFont("helvetica", "bold").setFontSize(11);
    doc.text("LIMELIGHT ADVERTISING & MARKETING NETWORK", 14, 14);
    doc
      .setTextColor("#292426")
      .setFontSize(16)
      .text(site ? "Recce / Site Measurement" : title, 14, 23);
  }
  header();
  if (logo)
    try {
      const image = await raster(logo);
      const h = Math.min(18, (30 * image.height) / image.width);
      doc.addImage(image, "PNG", width - 45, 7, (h * image.width) / image.height, h);
    } catch {
      missing++;
    }
  let y = 32;
  function line(text) {
    doc.setFontSize(10).setFont("helvetica", "normal");
    for (const part of doc.splitTextToSize(String(text), width - 28)) {
      if (y > height - 18) {
        doc.addPage();
        header();
        y = 32;
        doc.setFontSize(10).setFont("helvetica", "normal");
      }
      doc.text(part, 14, y);
      y += 6;
    }
  }
  if (site) {
    line(
      [site.client?.companyName, site.project?.name, site.name, site.code || site.outletId]
        .filter(Boolean)
        .join(" / "),
    );
    line([site.location?.name, site.address, site.city, site.state, site.pin].filter(Boolean).join(", "));
    line(
      "Assigned to " +
        (site.assignedEmployee?.name || "Unassigned") +
        "  |  " +
        (site.recceStatus || "draft"),
    );
  }
  const columns = site
    ? ["Measurement", "Width", "Height", "Quantity", "Area", "Date", "Employee", "Remarks"]
    : Object.keys(rows[0]);
  autoTable(doc, {
    startY: y,
    margin: { top: 30, bottom: 14 },
    head: [columns],
    body: rows.map((row) => columns.map((k) => String(row[k] ?? ""))),
    styles: { fontSize: site ? 8 : 7, overflow: "linebreak" },
    headStyles: { fillColor: "#842b3a" },
    rowPageBreak: "avoid",
    willDrawPage: ({ pageNumber }) => {
      if (pageNumber > 1) header();
    },
  });
  y = doc.lastAutoTable.finalY + 10;
  if (total) line("Grand total   " + total + " sq ft");
  if (site) {
    line(site.remarks || "");
    for (const url of site.photos || [])
      try {
        const image = await raster(url);
        const scale = Math.min(125 / image.width, 70 / image.height);
        if (y + scale * image.height > height - 20) {
          doc.addPage();
          header();
          y = 32;
        }
        doc.addImage(image, "JPEG", 14, y, scale * image.width, scale * image.height);
        y += scale * image.height + 6;
      } catch {
        missing++;
      }
    line("Signature   ____________________________________");
  }
  for (let i = 1; i <= doc.getNumberOfPages(); i++)
    doc
      .setPage(i)
      .setFontSize(8)
      .text(i + " / " + doc.getNumberOfPages(), width - 22, height - 6);
  doc.save(title + ".pdf");
  return missing;
}
