import { lazy, Suspense } from "react";
import { Hub } from "./Hub";

const Tanpura = lazy(() => import("@/features/tanpura/TanpuraPage"));
const Taal = lazy(() => import("@/features/taal/TaalPage"));
const TaalMaker = lazy(() => import("@/features/tools/TaalMakerPage"));
const Bols = lazy(() => import("@/features/tools/BolsPage"));
const Tuner = lazy(() => import("@/features/tuner/TunerPage"));
const Harmonium = lazy(() => import("@/features/harmonium/HarmoniumPage"));
const Ear = lazy(() => import("@/features/ear/EarPage"));

const s = (C: React.ComponentType) => () => <Suspense fallback={null}><C /></Suspense>;

export default function ToolsHub() {
  return (
    <Hub
      compact
      eyebrow="Tools"
      title="Tools"
      tabs={[
        { id: "tanpura", label: "Tanpura", render: s(Tanpura) },
        { id: "taal", label: "Taal & tabla", render: s(Taal) },
        { id: "taalmaker", label: "Taal maker", render: s(TaalMaker) },
        { id: "bols", label: "Tabla bols", render: s(Bols) },
        { id: "tuner", label: "Tuner", render: s(Tuner) },
        { id: "harmonium", label: "Harmonium", render: s(Harmonium) },
        { id: "ear", label: "Ear training", render: s(Ear) },
      ]}
    />
  );
}
