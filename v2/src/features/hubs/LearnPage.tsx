import { Hub } from "./Hub";
import RagaLibraryPage from "@/classic/pages/RagaLibraryPage";
import GlossaryPage from "@/classic/pages/GlossaryPage";
import ReferenceLibrary from "@/classic/pages/ReferenceLibrary";
import { LearnHome } from "@/features/learn/LearnHome";
import { LessonPlayer } from "@/features/learn/LessonPlayer";
import { PlacementTest } from "@/features/learn/PlacementTest";
import { findLesson, allLessons } from "@/features/learn/course";
import { todayPlan, useLearn } from "@/features/learn/progress";
import { useMemo } from "react";

export default function LearnPage() {
  const active = useLearn((s) => s.active);
  const { level, done, close, open } = useLearn();
  // Today's plan is fixed for the session once opened.
  const today = useMemo(() => (level ? todayPlan(level, done).lesson : null), [level, active?.id === "today"]); // eslint-disable-line react-hooks/exhaustive-deps

  if (active?.id === "placement") return <PlacementTest onDone={close} />;
  if (active?.id === "today" && today) return <LessonPlayer lesson={today} />;
  if (active) {
    const found = findLesson(active.id);
    if (found) {
      const list = allLessons(found.level);
      const i = list.findIndex((x) => x.lesson.id === found.lesson.id);
      const after = list[i + 1];
      return <LessonPlayer lesson={found.lesson} onNext={after ? () => open(after.lesson.id) : undefined} nextLabel={after ? `Next: ${after.lesson.title}` : undefined} />;
    }
  }

  return (
    <Hub
      eyebrow="Learn"
      title="Learn"
      classic={false}
      tabs={[
        { id: "path", label: "My path", render: () => <LearnHome /> },
        { id: "ragas", label: "Ragas", render: () => <div className="classic hub-body"><RagaLibraryPage /></div> },
        { id: "glossary", label: "Glossary", render: () => <div className="classic hub-body"><GlossaryPage /></div> },
        { id: "reference", label: "Reference recordings", render: () => <div className="classic hub-body"><ReferenceLibrary /></div> },
      ]}
    />
  );
}
