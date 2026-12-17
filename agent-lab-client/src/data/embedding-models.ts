import type {
  AgentEmbeddingAltGroupModel,
  AgentEmbeddingGuideModel,
  AgentEmbeddingModelType,
} from "~/types";

/** Gemini đang được hỗ trợ; model local cũ chỉ dùng để giải thích dữ liệu đã lưu. */
export const embeddingGuideData: Record<
  AgentEmbeddingModelType,
  AgentEmbeddingGuideModel
> = {
  "gemini-embedding-001": {
    name: "gemini-embedding-001",
    repo: "Google Gemini API",
    tagline: "Multilingual embeddings via API, with separate query and document tasks.",
    dim: "768",
    maxTokens: "2048",
    size: "Hosted API",
    strengths: [
      "No model weights or PyTorch in server memory",
      "Multilingual retrieval, including Vietnamese",
      "Small batches with normalized 768-dimensional vectors",
    ],
    weaknesses: [
      "Requires network access and a Gemini API key",
      "API quotas apply; text is sent to Google",
    ],
    useWhen: "Hosting a small RAG app with limited server memory.",
  },
  "bge-base-en": {
    name: "bge-base-en",
    repo: "BAAI/bge-base-en-v1.5",
    tagline:
      "Accurate English retrieval model. Asymmetric: only queries get an instruction prefix.",
    dim: "768",
    maxTokens: "512",
    size: "~110M params · ~440MB",
    strengths: [
      "Strong retrieval quality for English, well ranked on MTEB for its size",
      "512-token window fits our ~800-character chunks comfortably",
      "Query instruction helps short questions match long passages",
    ],
    weaknesses: [
      "About 5× slower than MiniLM on CPU",
      "English only: other languages retrieve poorly",
      "Forgetting the query instruction lowers quality a little",
    ],
    useWhen:
      "You want the best answers on English documents and can wait a bit longer for indexing.",
  },
  minilm: {
    name: "minilm",
    repo: "sentence-transformers/all-MiniLM-L6-v2",
    tagline:
      "Tiny and very fast classic. Symmetric: queries and passages are embedded the same way.",
    dim: "384",
    maxTokens: "256",
    size: "~22M params · ~90MB",
    strengths: [
      "Downloads in seconds and embeds very fast, even on a laptop CPU",
      "Small vectors: half the storage and RAM of bge-base-en",
      "No prefixes to remember",
    ],
    weaknesses: [
      "Lower retrieval quality on tricky or paraphrased questions",
      "Only 256 tokens: the tail of long chunks is cut off",
      "Trained for general similarity, not specifically for search",
    ],
    useWhen:
      "You want a quick live demo, short documents, or a baseline to compare against.",
  },
};

/** Các model khác hay gặp — demo chưa hỗ trợ, để biết khi chọn cho dự án thật. */
export const embeddingAltGroupsData: AgentEmbeddingAltGroupModel[] = [
  {
    title: "Open source, run locally",
    items: [
      {
        name: "bge-small-en-v1.5 / bge-large-en-v1.5",
        kind: "local",
        dim: "384 / 1024",
        note: "Smaller and larger siblings of bge-base-en: trade speed for quality.",
      },
      {
        name: "nomic-embed-text-v1.5",
        kind: "local",
        dim: "768",
        note: "Long 8192-token context, runs out of the box with Ollama.",
      },
      {
        name: "e5-base-v2 / e5-large-v2",
        kind: "local",
        dim: "768 / 1024",
        note: "Strong English models; need \"query: \" / \"passage: \" prefixes.",
      },
      {
        name: "gte-base-en-v1.5",
        kind: "local",
        dim: "768",
        note: "Alibaba model with an 8192-token context for long documents.",
      },
      {
        name: "bge-m3 / multilingual-e5",
        kind: "local",
        dim: "1024 / 384+",
        note: "Multilingual options when documents are not only in English.",
      },
    ],
  },
  {
    title: "Hosted APIs (paid / free tier)",
    items: [
      {
        name: "OpenAI text-embedding-3-small / -large",
        kind: "api",
        dim: "1536 / 3072",
        note: "Popular and cheap; dimensions can be shortened.",
      },
      {
        name: "Google gemini-embedding",
        kind: "api",
        dim: "up to 3072",
        note: "Strong multilingual quality, has a free tier.",
      },
      {
        name: "Cohere embed-english / embed-multilingual",
        kind: "api",
        dim: "1024",
        note: "Built for search, pairs with Cohere's reranker.",
      },
      {
        name: "Voyage AI voyage-3.5",
        kind: "api",
        dim: "1024",
        note: "High retrieval quality; domain models for code, law and finance.",
      },
    ],
  },
];

/** Gợi ý chọn model cho dự án thật. */
export const embeddingTipsData = [
  "Match the language of your documents first: an English-only model fails on other languages.",
  "Local keeps data in-house and is free; APIs need no GPU but send your documents to a third party.",
  "More dimensions is not always better, but it always costs more storage and RAM.",
  "Switching models means re-embedding the whole knowledge base: vectors from two models are not comparable.",
  "Use the MTEB leaderboard to shortlist, then measure on your own documents and questions.",
];
