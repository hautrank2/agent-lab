import type { Metadata } from "next";
import { Suspense } from "react";
import { Spinner } from "~/components/ui/spinner";
import { QaApp } from "./_components/qa-app";

export const metadata: Metadata = {
  title: "Q&A",
};

/** Hỏi đáp trong console: chọn agent, chat, lịch sử hội thoại lưu trong MongoDB. */
export default function QaPage() {
  return (
    // QaApp đọc ?c= / ?agent= bằng useSearchParams — cần Suspense để phần còn lại prerender được.
    <Suspense
      fallback={
        <div className="grid h-full place-items-center text-muted-foreground">
          <Spinner />
        </div>
      }
    >
      <QaApp />
    </Suspense>
  );
}
