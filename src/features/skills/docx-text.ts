import { strFromU8, unzipSync } from "fflate";

const entities = new Map([
  ["&amp;", "&"],
  ["&lt;", "<"],
  ["&gt;", ">"],
  ["&quot;", '"'],
  ["&apos;", "'"],
]);

// Plain text of a Word document's XML body: paragraphs, line breaks and table cells.
export function wordXmlText(xml: string): string {
  return xml
    .replaceAll(/<w:tab\b[^>]*\/>/gu, "\t")
    .replaceAll(/<w:br\b[^>]*\/>/gu, "\n")
    .replaceAll("</w:tc>", " | ")
    .replaceAll("</w:p>", "\n")
    .replaceAll(/<[^>]+>/gu, "")
    .replaceAll(/&(?:amp|lt|gt|quot|apos);/gu, (entity) => entities.get(entity) ?? entity)
    .replaceAll(/[ \t]+\n/gu, "\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim();
}

export function docxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, { filter: (file) => file.name === "word/document.xml" });
  const body = files["word/document.xml"];
  if (body === undefined) {
    throw new Error("El archivo no es un documento de Word válido.");
  }
  return wordXmlText(strFromU8(body));
}
