"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { WorkspaceErrorCard } from "@/components/workspace/workspace-error-card";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  return (
    <main className="ws-root min-h-dvh px-4 py-8">
      <div className="mx-auto max-w-xl">
        <WorkspaceErrorCard
          title="Ruang kerja gagal dimuat"
          message="Penyimpanan ruang kerja sedang tidak tersedia."
          onRetry={() => startTransition(() => {
            router.refresh();
            reset();
          })}
        />
      </div>
    </main>
  );
}
