import type { ImageInput } from "./provider-token-counts";

import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

const IMAGE_TYPES: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
};

const ACCEPTED_EXTENSIONS = [
    ".txt", ".md", ".csv", ".html", ".css", ".js", ".jsx", ".ts", ".tsx", ".json",
    ".py", ".java", ".c", ".cpp", ".h", ".hpp", ".go", ".rs", ".docx", ".xlsx", ".xls", ".pdf",
    ...Object.keys(IMAGE_TYPES),
];
export const ACCEPT_FILES = ACCEPTED_EXTENSIONS.join(",");

export type Attachment = { id: string; name: string } & (
    { kind: "text"; text: string } | { kind: "image"; image: ImageInput }
);

async function readImage(file: File, type: string): Promise<ImageInput> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Cannot read the image."));
        reader.readAsDataURL(new Blob([file], { type }));
    });

    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) throw new Error("Cannot read the image dimensions.");

    if (type === "image/jpeg" || type === "image/png") {
        return { mimeType: type, dataUrl, width, height };
    }

    // Flatten GIF and WebP to a still PNG for providers with narrower format support.
    const bitmap = await createImageBitmap(new Blob([file], { type }));
    try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Cannot convert the image to PNG.");
        context.drawImage(bitmap, 0, 0, width, height);
        const png = canvas.toDataURL("image/png");
        if (png === "data:,") throw new Error("The image is too large to convert to PNG.");
        return { mimeType: "image/png", dataUrl: png, width, height };
    } finally {
        bitmap.close();
    }
}

async function extractText(file: File, extension: string): Promise<string> {
    if (extension === ".docx") {
        const mammoth = await import("mammoth");
        return (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
    }
    if (extension === ".xlsx" || extension === ".xls") {
        const XLSX = await import("xlsx");
        const book = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array" });
        return book.SheetNames.map(name => {
            const rows = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[name], { header: 1, defval: "" });
            return rows.map(row => row.join(" ")).join("\n");
        }).join("\n");
    }
    if (extension === ".pdf") {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
        try {
            const pages: string[] = [];
            for (let index = 1; index <= pdf.numPages; index++) {
                const page = await pdf.getPage(index);
                const { items } = await page.getTextContent();
                pages.push(items.map(item => "str" in item ? item.str : "").join(" "));
            }
            return pages.join("\n");
        } finally {
            await pdf.destroy();
        }
    }
    return file.text();
}

export async function readAttachment(file: File): Promise<Attachment> {
    const id = crypto.randomUUID();
    const extension = "." + file.name.split(".").pop()?.toLowerCase();
    const imageType = Object.values(IMAGE_TYPES).includes(file.type) ? file.type : IMAGE_TYPES[extension];

    if (imageType) {
        return { id, name: file.name, kind: "image", image: await readImage(file, imageType) };
    }
    if (!ACCEPTED_EXTENSIONS.includes(extension)) {
        throw new Error("Unsupported file type.");
    }
    return { id, name: file.name, kind: "text", text: (await extractText(file, extension)).trim() };
}
