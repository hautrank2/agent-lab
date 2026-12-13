# Design Brief: Document Processing Pipeline

Create a polished, distinctive architecture infographic explaining a document processing pipeline. The infographic will be posted on LinkedIn and should be easy to read on a phone.

**Language requirement: All visible text in the final infographic must be in English.** Use the exact English copy below where specified.

## 1. Goal and scope

Explain how an uploaded file becomes an indexed collection of text chunks and embeddings:

**Upload file → Extract sections → Split chunks → Generate embeddings → Store knowledge index**

Cover the document pipeline only. Do not add chat, prompt assembly, LLM generation, RAG retrieval, tool calling, or an overview of the entire application.

The primary message is the transformation of data at each stage. Make the five stages and their connecting arrows the strongest visual elements.

## 2. Canvas and composition

- Portrait rectangle, **4:5 aspect ratio**.
- Final PNG resolution: **2160 × 2700 pixels**.
- Optimize readability for a display width of approximately 400 pixels.
- Use a single vertical flow, **top to bottom**, with five large stages numbered **01–05**.
- Place the pipeline inside one enclosing boundary labeled **“Server · Document Processing Service”**.
- Add a small upload symbol above the first stage to represent the incoming file.
- Give each stage a substantial 3D icon, a clear title, and no more than two concise explanatory lines. Optional metadata labels may use smaller type.
- Leave generous space between stages for connectors and their data labels.
- Place a compact asynchronous-processing explanation and status strip below the pipeline.
- Keep a clear reading order: headline → five stages → asynchronous lifecycle → footer.

Do not arrange all five stages in a horizontal row. Do not use a zigzag or a maze of connectors.

## 3. Visual direction

Use **light mode** with a calm, warm, editorial feel inspired by Claude’s restrained visual style: generous whitespace, considered typography, subtle depth, and minimal decoration.

Keep the application’s actual primary blue as the main accent. Do not replace it with Claude’s terracotta brand color.

### Color palette

| Role | Color |
| --- | --- |
| Primary accent | `#027BB9` |
| Light primary container | `#D5EEFF` |
| Overall background | `#FAF9F6` |
| Card surface | `#FFFFFF` |
| Main text | `#202B36` |
| Secondary text | `#607080` |
| Subtle borders | `#DFE6EB` |

Very pale sage or lavender accents may distinguish the embedding and storage stages. Keep secondary accents restrained.

Use softly rounded cards, subtle shadows, and strong hierarchy. The result should feel like a designed editorial infographic, not a screenshot of a dashboard or a default flowchart template.

Avoid dark backgrounds, neon colors, strong glow, heavy glass effects, and gradients covering the entire canvas.

### Typography

- Use a legible, professional typeface with a clear hierarchy.
- A restrained serif headline paired with a clean sans-serif body is acceptable if the combination stays cohesive.
- As a starting point at 2160 px canvas width: headline approximately 110–130 px, stage titles 78–90 px, and explanatory text 56–64 px. Adjust copy and layout to preserve mobile readability.
- Keep lines short and avoid paragraph-sized blocks of text.
- Technical field names may use a compatible monospace face.
- Check the complete design at approximately 400 px display width before delivery.

## 4. 3D icon system

Create a consistent family of 3D icons rather than mixing unrelated assets.

- Isometric or three-quarter perspective.
- Soft matte or clay-like materials with lightly rounded edges.
- Soft lighting from the upper left.
- Gentle contact shadows and believable depth.
- White, primary blue, and pastel blue as the base colors.
- Restrained secondary accents where useful.
- Large enough to remain recognizable on a phone.

Do not use emoji. Avoid glossy chrome, excessive reflections, unrelated decorative objects, or inconsistent camera angles.

### Icon concepts

1. **Upload:** a folded-corner document or a document entering an upload tray.
2. **Sections:** a small set of separated, layered document pages.
3. **Chunks:** text fragments or modular blocks, with a subtle visual suggestion of overlap.
4. **Embeddings:** a numeric matrix, vector bars, or a document fragment transforming into numbers. Avoid suggesting that this stage is a graph database.
5. **Knowledge index:** a database containing text records and vectors.

## 5. Exact infographic copy

### Header

**Headline:**

From File to Knowledge Index

**Subtitle:**

Upload once. Turn documents into searchable knowledge.

**Enclosing boundary label:**

Server · Document Processing Service

### Stage 01

**Title:** Upload & Save Original

**Description:**

- Accept PDF, DOCX, XLSX, TXT, or Markdown.
- Validate the file; save the original and its storage key.

**Optional small label:**

Storage: Local / Cloudflare R2

### Stage 02

**Title:** Extract Sections

**Description:**

- Extract and normalize text.
- Preserve PDF page or XLSX sheet references.

### Stage 03

**Title:** Split Chunks

**Description:**

- Split along paragraph, sentence, and word boundaries.
- Apply chunk size and overlap, measured in characters.

**Optional small labels:**

`chunk_size` · `chunk_overlap`

### Stage 04

**Title:** Generate Embeddings

**Description:**

- Encode each chunk with the knowledge base’s model.
- Produce one L2-normalized vector per chunk.

Make the **one chunk → one vector** relationship visually clear.

### Stage 05

**Title:** Store Knowledge Index

**Description:**

- Store text, vectors, and metadata in MongoDB.
- Update the KB revision; mark the document ready.

**Optional small metadata labels:**

`document_id` · `page` · `chunk_index`

## 6. Connectors and data labels

The arrows are a central part of the explanation, not decoration.

- Draw clear downward arrows between consecutive stages.
- Use the primary accent `#027BB9`.
- Use a confident stroke weight and unmistakable arrowheads.
- Give each arrow its own whitespace.
- Never run an arrow through a card, icon, or text.
- Place short data labels beside the arrows, optionally inside pale-blue pills.

Use these exact labels:

| Connection | Label |
| --- | --- |
| Upload → Extract | File bytes |
| Extract → Split | Sections |
| Split → Embed | Chunks |
| Embed → Store | Vectors + chunk text |

Ensure the arrow between embedding and storage communicates that the stored record includes text and source metadata as well as the embedding vector.

## 7. Asynchronous processing lifecycle

Add a compact supporting strip below the main pipeline. It must explain the timing accurately without competing with the five stages.

**Copy:**

The upload API returns HTTP 202 after saving and enqueueing the file. A background worker continues processing.

**Status strip:**

`queued → processing → ready`

**Small error branch:**

`processing → error`

Do not place HTTP 202 after embedding or vector storage. It is returned after the original file is saved and the work is queued, without waiting for ingestion to finish.

For technical accuracy, the source implementation uses a background worker inside the API process. Do not introduce Redis, Kafka, Celery, or a separate worker service.

## 8. Footer

**Closing note:**

The original file is retained so chunks and embeddings can be rebuilt when settings change.

**Small brand signature:**

Agent Lab

## 9. Accuracy constraints

- Local storage and Cloudflare R2 are supported alternatives; do not imply both are active simultaneously.
- Chunk size and overlap are measured in characters, not tokens.
- Each chunk receives one embedding vector using the knowledge base’s selected embedding model.
- Vectors are L2-normalized.
- MongoDB stores chunk text, vectors, and source metadata.
- The KB revision changes when the chunk/vector set changes.
- Preserve the original file for reprocessing.
- Do not add OCR, a separate vector database, a specific embedding model, or infrastructure not listed in this brief.
- This is a document ingestion diagram. Search and answer generation are outside its scope.

## 10. Deliverables and acceptance criteria

Deliver:

1. A finished **2160 × 2700 px PNG** suitable for a portrait LinkedIn post.
2. An **editable source file**, preferably SVG or a layered design file.

Before delivery, verify:

- All visible text is in English and spelled correctly.
- The five stage titles and arrow directions are readable at approximately 400 px display width.
- Icons have consistent perspective, material, lighting, and scale.
- There are no overlapping labels, clipped text, or connectors crossing unrelated elements.
- The main pipeline has stronger visual emphasis than status details and metadata.
- The result uses light mode, the project’s primary blue, and the requested warm editorial style.
- The composition looks deliberate and distinctive, with enough whitespace to remain clear on a phone.

If copy does not fit, simplify secondary copy rather than shrinking it into unreadable text. Preserve stage titles, connector labels, and technical meaning.

## 11. Final accepted animation specification

This section supersedes earlier layout and motion suggestions when reproducing the final animation.

- Portrait 1080 × 1350 px (4:5), light mode, English text, primary blue #027BB9.
- Compact processing blocks on the left; a vertical transport rail on the right.
- A large payload enters each block through its horizontal connector. It stops inside the block before continuing to the next one.
- Keep continuous particles on the rail and connectors, and gentle floating motion on the small 3D icons.
- Morph payload geometry in place; do not substitute icons with an opacity crossfade.
- Extract: the DOCX cover pivots open and its pages physically fan apart.
- Chunk: pages are cut into moving strips that separate and regroup into chunks. Small boundary bands illustrate overlap.
- Embed: the chunk rectangles stretch into numeric rows. Text strokes contract and numeric components resolve from left to right, keeping the chunk-to-vector relationship visible.
- Store: numeric rows compress into storage layers, followed by a completion check.
- Each processing stop lasts approximately 2.8 seconds, including about 2 seconds of transformation. Travel between consecutive stops lasts about 1 second.
- The final video is 20 seconds at 30 fps, H.264 MP4, with no audio. The GIF preview loops at 15 fps.
- Motion is illustrative, not a measurement of real processing duration. Page and vector shapes are schematic representations.
- Preserve the original-file and HTTP 202 explanations. The upload acknowledgement precedes completion of background processing.

Final deliverables: `document-processing.mp4`, `document-processing.gif`, `poster.png`, `build_animation.py`, and its local `assets/` directory.
