import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import OpenAI from "openai";
import KnowledgeChunk from "../model/knowledgeChunkModel.js";
import { isOpenAIConfigured } from "../services/chatbotService.js";
import {
  EMBEDDING_MODEL,
  MAX_KNOWLEDGE_CHUNKS,
  chunkDocumentPages,
} from "../services/knowledgeBaseService.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");
const knowledgeDirectory = path.resolve(scriptDirectory, "../knowledge-base");
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 300;
const EMBEDDING_BATCH_SIZE = 32;

const readSourcePages = async (extension, buffer) => {
  if (extension !== ".pdf") {
    return [{ text: new TextDecoder("utf-8", { fatal: true }).decode(buffer), page: null }];
  }

  const pages = [];
  let pageNumber = 0;
  await pdfParse(buffer, {
    pagerender: async (pageData) => {
      pageNumber += 1;
      if (pageNumber > MAX_PDF_PAGES) {
        throw new Error(`PDFs are limited to ${MAX_PDF_PAGES} pages.`);
      }
      const textContent = await pageData.getTextContent();
      const text = textContent.items.map((item) => item.str).join(" ");
      pages.push({ text, page: pageNumber });
      return text;
    },
  });
  return pages;
};

const embedChunks = async (client, chunks) => {
  const embeddings = [];
  for (let offset = 0; offset < chunks.length; offset += EMBEDDING_BATCH_SIZE) {
    const batch = chunks.slice(offset, offset + EMBEDDING_BATCH_SIZE);
    const response = await client.embeddings.create({
      model: EMBEDDING_MODEL,
      input: batch.map(({ content }) => content),
    });
    const orderedEmbeddings = response.data
      .sort((left, right) => left.index - right.index)
      .map(({ embedding }) => embedding);
    embeddings.push(...orderedEmbeddings);
  }
  return embeddings;
};

const ingestSource = async (client, fileName) => {
  const filePath = path.join(knowledgeDirectory, fileName);
  const fileStats = await stat(filePath);
  if (fileStats.size > MAX_SOURCE_BYTES) {
    throw new Error(`${fileName} exceeds the 20 MB source file limit.`);
  }

  const buffer = await readFile(filePath);
  const extension = path.extname(fileName).toLowerCase();
  const pages = await readSourcePages(extension, buffer);
  const chunks = chunkDocumentPages(pages);
  if (chunks.length === 0) throw new Error(`${fileName} contains no extractable text.`);

  const sourcePath = path.basename(fileName);
  const sourceTitle = path.basename(fileName, extension);
  const sourceHash = createHash("sha256").update(buffer).digest("hex");
  const priorChunkCount = await KnowledgeChunk.countDocuments({ sourcePath });
  const currentChunkCount = await KnowledgeChunk.countDocuments();
  if (currentChunkCount - priorChunkCount + chunks.length > MAX_KNOWLEDGE_CHUNKS) {
    throw new Error(`The knowledge base is limited to ${MAX_KNOWLEDGE_CHUNKS} chunks.`);
  }

  const embeddings = await embedChunks(client, chunks);
  if (embeddings.length !== chunks.length) {
    throw new Error(`Embedding count mismatch while indexing ${fileName}.`);
  }

  await KnowledgeChunk.bulkWrite(
    chunks.map((chunk, chunkIndex) => ({
      updateOne: {
        filter: { sourcePath, sourceHash, chunkIndex },
        update: {
          $set: {
            sourceTitle,
            content: chunk.content,
            page: chunk.page,
            embedding: embeddings[chunkIndex],
          },
        },
        upsert: true,
      },
    })),
    { ordered: true }
  );
  await KnowledgeChunk.deleteMany({ sourcePath, sourceHash: { $ne: sourceHash } });

  return chunks.length;
};

const main = async () => {
  dotenv.config({ path: path.resolve(scriptDirectory, "../.env") });
  if (!process.argv.includes("--confirm-approved-non-phi")) {
    throw new Error(
      "Confirm that every source is approved for external AI processing and contains no patient-identifiable data by passing --confirm-approved-non-phi."
    );
  }
  if (!isOpenAIConfigured()) throw new Error("OPENAI_API_KEY is required for document embeddings.");
  if (!process.env.MONGO_URL) throw new Error("MONGO_URL is required for the knowledge store.");

  const fileNames = (await readdir(knowledgeDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && [".pdf", ".md", ".txt"].includes(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort();
  if (fileNames.length === 0) {
    throw new Error("No PDF, Markdown, or text sources found in server/knowledge-base.");
  }

  await mongoose.connect(process.env.MONGO_URL);
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    let totalChunks = 0;
    for (const fileName of fileNames) {
      const chunks = await ingestSource(client, fileName);
      totalChunks += chunks;
      console.log(`Indexed ${fileName}: ${chunks} chunks`);
    }
    console.log(`Knowledge base ingestion complete: ${totalChunks} chunks processed.`);
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error("Knowledge base ingestion failed:", error.message);
  process.exitCode = 1;
});
