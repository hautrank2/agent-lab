# Document Processing

Final animation: a large payload follows the right-hand transport rail, enters each processing block on the left, pauses and physically transforms from DOCX into pages, chunks, numeric vectors and indexed data.

## Final files

| File | Purpose |
| --- | --- |
| [document-processing.mp4](document-processing.mp4) | Posting master: 1080 × 1350 px, 4:5 portrait, 20 seconds, 30 fps, H.264, no audio |
| [document-processing.gif](document-processing.gif) | Looping preview: 648 × 810 px, 15 fps |
| [poster.png](poster.png) | Static preview from the final animation |
| [linkedin-caption.md](linkedin-caption.md) | One ready-to-use Vietnamese caption following the shared LinkedIn guidelines |
| [design-brief.en.md](design-brief.en.md) | English design brief; section 11 records the accepted final animation behavior |
| [build_animation.py](build_animation.py) | Final deterministic renderer |
| [assets](assets/) | Local background and 3D icon sources (SVG) plus raster assets used by the renderer |

## Rebuild

From the repository root, install the rendering dependencies into your Python environment:

```powershell
python -m pip install Pillow imageio-ffmpeg
python docs/document-processing/build_animation.py --render
```

The script uses Segoe UI fonts from `C:/Windows/Fonts`. It can also use dependencies already installed under `.tmp/animation-deps` in this checkout. Rebuilding overwrites the final MP4, GIF and poster in this folder. Encoding logs go to `.tmp/document-processing-render`.

The renderer uses only local assets. It does not depend on previous animation versions or the system-architecture diagram.

## Technical scope

Original file → sections → overlapping chunks → one L2-normalized embedding per chunk → MongoDB text, vectors and metadata. The original remains available for reprocessing. Upload returns HTTP 202 after saving and enqueueing; ingestion continues in the background.

Animation timing, page movements and numeric rows are illustrative. The animation covers ingestion, not retrieval or answer generation.
