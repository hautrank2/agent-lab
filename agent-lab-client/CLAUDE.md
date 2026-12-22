# Agent Lab client — project context

@docs/rules/source-code-rule.md
@docs/rules/complex-component-rule.md

## What it is

Giao diện Next.js của RAG Studio (Nimbus): tổng quan, knowledge base, data source, agent,
Lab chunking / embedding và trang hỏi đáp `/qa`. Mọi trang nằm ở gốc `/`, dùng chung một
console (sidebar) sau đăng nhập; riêng `/explore` (landing), `/explore/challenge` và
`/trial` (chat thử, không lưu hội thoại) là trang khách, không cần đăng nhập và chỉ gọi
`/api/public/...` (xem `src/app/_components/studio-frame.tsx`). Gọi server FastAPI ở `../agent-lab-server` (`NEXT_PUBLIC_API_URL`, mặc định
http://localhost:8100) dưới prefix `/api`.
Trả lời bằng tiếng Việt. Giữ nguyên các thay đổi chưa commit không liên quan.

Rules thêm ở `.claude/rules/`: `code-style.md`, `styles.md`, `ui-locations.md`
(giữ class vị trí ngữ nghĩa như `studio-qa-thread`, ưu tiên Tailwind utility).

## Stack

Next.js 16 App Router, React 19, strict TypeScript, Tailwind v4, shadcn/ui, lucide-react,
react-hook-form + zod (form agent / knowledge base), pnpm. Không có test runner.

## Structure

- `src/app/layout.tsx`: theme, font, cấu hình server, console shell cho mọi trang.
- `src/app/_components/`: dùng chung — console-shell, overview, theme, config-provider, avatar…
- `src/app/{knowledge,data-sources,agents,lab,qa}/`: mỗi trang một folder, component riêng trong `_components/`.
- `src/lib/agent-api.ts`: client API; `src/types/agent.ts`: type khớp `agent-lab-server/src/schemas`.
- `src/styles/studio-theme.css`: token theme sáng / tối của studio.

## Verification

Run `pnpm exec tsc --noEmit`, `pnpm lint`, and `pnpm build`.
Dev: `pnpm dev` → http://localhost:8180

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->
