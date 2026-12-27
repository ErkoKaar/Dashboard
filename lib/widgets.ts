import { ComponentType } from "react";
import { IS_DEMO } from "@/lib/demo/mode";
import { TasksWidget } from "@/components/widgets/TasksWidget";
import { HabitsWidget } from "@/components/widgets/HabitsWidget";
import { HabitWeekWidget } from "@/components/widgets/HabitWeekWidget";
import { NicotineWidget } from "@/components/widgets/NicotineWidget";
import { CalendarWidget } from "@/components/widgets/CalendarWidget";
import { StreaksWidget } from "@/components/widgets/StreaksWidget";
import { QuickNotesWidget } from "@/components/widgets/QuickNotesWidget";
import { TaskManagerWidget } from "@/components/widgets/TaskManagerWidget";
import { FileSystemWidget } from "@/components/widgets/FileSystemWidget";
import { WishlistWidget } from "@/components/widgets/WishlistWidget";
import { GoalsWidget } from "@/components/widgets/GoalsWidget";
import { DelfiBasketballWidget } from "@/components/widgets/DelfiBasketballWidget";
import { EstLatWidget, EuroLeagueWidget, EuropeCupWidget, NbaWidget } from "@/components/widgets/NbaWidget";

export type DashboardContext = "personal" | "habits" | "taskmanager" | "notes" | "files" | "wishlist" | "goals" | "delfi" | "nba" | "euroleague" | "estlat" | "europecup";

export interface WidgetDefinition {
  id: string;
  Component: ComponentType;
  colSpan: string;
  context: DashboardContext;
}

const HALF = "col-span-12 md:col-span-6";
const FULL = "col-span-12";


export const WIDGET_REGISTRY: WidgetDefinition[] = [
  { id: "tasks", Component: TasksWidget, colSpan: HALF, context: "personal" },
  { id: "habits", Component: HabitsWidget, colSpan: HALF, context: "personal" },
  { id: "calendar", Component: CalendarWidget, colSpan: HALF, context: "personal" },
  { id: "streaks", Component: StreaksWidget, colSpan: HALF, context: "personal" },
  // Isiklik plokk: avalikus demos ja README piltidel seda ei näidata.
  ...(IS_DEMO ? [] : [{ id: "nicotine", Component: NicotineWidget, colSpan: FULL, context: "habits" } as const]),
  { id: "habit-week", Component: HabitWeekWidget, colSpan: FULL, context: "habits" },
  { id: "taskmanager", Component: TaskManagerWidget, colSpan: FULL, context: "taskmanager" },
  { id: "quick-notes", Component: QuickNotesWidget, colSpan: FULL, context: "notes" },
  { id: "file-system", Component: FileSystemWidget, colSpan: FULL, context: "files" },
  { id: "wishlist", Component: WishlistWidget, colSpan: FULL, context: "wishlist" },
  { id: "goals", Component: GoalsWidget, colSpan: FULL, context: "goals" },
  { id: "delfi-basketball", Component: DelfiBasketballWidget, colSpan: FULL, context: "delfi" },
  { id: "nba", Component: NbaWidget, colSpan: FULL, context: "nba" },
  { id: "euroleague", Component: EuroLeagueWidget, colSpan: FULL, context: "euroleague" },
  { id: "estlat", Component: EstLatWidget, colSpan: FULL, context: "estlat" },
  { id: "europecup", Component: EuropeCupWidget, colSpan: FULL, context: "europecup" },
];
