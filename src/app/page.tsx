import { Suspense } from "react";
import { SeedMapWorkspace } from "@/components/map/SeedMapWorkspace";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex-1 flex items-center justify-center text-sm text-zinc-400">
          Loading Seed Map...
        </div>
      }
    >
      <SeedMapWorkspace />
    </Suspense>
  );
}
