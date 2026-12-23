import { LoadingState } from "@/components/ui";
import { lazy, Suspense, type ComponentProps } from "react";

const load = () => import("@/world/golf/GolfGame");
const Golf = lazy(() => load().then((loaded) => ({ default: loaded.GolfGame })));

export const preloadGolf = () => load();

export const LazyGolf = (props: ComponentProps<typeof Golf>) => (
  <Suspense fallback={<LoadingState />}>
    <Golf {...props} />
  </Suspense>
);
