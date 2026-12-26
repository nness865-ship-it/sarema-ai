import { lazy, Suspense } from "react";
import { Hub } from "./Hub";

const Analyse = lazy(() => import("./AnalysePage"));
const Guru = lazy(() => import("./GuruRoute"));
const PhraseEditor = lazy(() => import("@/classic/components/PhraseEditor"));
const PaltaTaalPlayer = lazy(() => import("@/classic/components/PaltaTaalPlayer"));
const TaanBuilder = lazy(() => import("@/classic/components/TaanBuilder"));
const MyLibrary = lazy(() => import("@/classic/pages/MyLibrary"));

function Page({ title, blurb, children }: { title: string; blurb: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="display mb-2 text-[44px] leading-none">{title}</h1>
      <p className="mb-8 max-w-[62ch] text-[15px] text-fg-dim">{blurb}</p>
      <div className="classic hub-body space-y-6">
        <Suspense fallback={null}>{children}</Suspense>
      </div>
    </div>
  );
}

export default function StudioHub() {
  return (
    <Hub
      compact
      eyebrow="Studio"
      title="Studio"
      tabs={[
        { id: "analyse", label: "Analyse", render: () => <Suspense fallback={null}><Analyse /></Suspense> },
        { id: "phrases", label: "Phrases", render: () => <Page title="Phrases" blurb="Write a phrase in sargam, hear it, and fit it to any taal."><PhraseEditor /><PaltaTaalPlayer /></Page> },
        { id: "taans", label: "Taans", render: () => <Page title="Taans" blurb="Build taans from a raga's notes and hear them at speed."><TaanBuilder /></Page> },
        { id: "library", label: "My library", render: () => <div className="classic hub-body"><Suspense fallback={null}><MyLibrary /></Suspense></div> },
        { id: "guru", label: "Guru", render: () => <Suspense fallback={null}><Guru /></Suspense> },
      ]}
    />
  );
}
