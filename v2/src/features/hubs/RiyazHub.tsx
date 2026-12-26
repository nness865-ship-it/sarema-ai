import { Hub } from "./Hub";
import RiyazRoute from "@/features/riyaz/RiyazRoute";
import { ProgressView, RoutinesList } from "@/features/routines/RoutinesPage";

export default function RiyazHub() {
  return (
    <Hub
      compact
      eyebrow="Riyaz"
      title="Riyaz"
      tabs={[
        { id: "trainer", label: "Trainer", render: () => <RiyazRoute /> },
        { id: "routines", label: "Routines", render: () => <RoutinesList /> },
        { id: "progress", label: "Progress", render: () => <ProgressView /> },
      ]}
    />
  );
}
