import type { CalendarEvent, GyomusilDatabase } from "@/types/domain";

export function getUnifiedCalendarEvents(db: GyomusilDatabase): CalendarEvent[] {
  const manualEvents: CalendarEvent[] = [...db.calendarEvents];
  const weeklyEvents: CalendarEvent[] = [];

  const weeklyCollections = db.collections.filter(
    (c) => c.templateKey === "weekly-plan" && c.status !== "ARCHIVED"
  );

  for (const col of weeklyCollections) {
    const subs = db.submissions.filter(
      (s) => s.collectionId === col.id && s.status !== "DRAFT"
    );
    const targetById = new Map(col.targets.map((t) => [t.id, t]));

    for (const sub of subs) {
      const target = targetById.get(sub.targetId);
      const deptName = target?.label ?? "기타 부서";
      const rows = sub.answers["weekly_items"];
      if (!Array.isArray(rows)) continue;

      rows.forEach((rawRow, idx) => {
        if (!rawRow || typeof rawRow !== "object") return;
        const row = rawRow as Record<string, string | number | boolean>;
        const date = String(row.date ?? "").trim();
        const task = String(row.task ?? "").trim();
        if (!date || !task) return;

        weeklyEvents.push({
          id: `wp-${col.id}-${sub.id}-${idx}`,
          schoolId: db.school.id,
          date,
          timeOrPeriod: String(row.time_or_period ?? "").trim() || undefined,
          deptName,
          title: task,
          audience: String(row.audience ?? "").trim() || undefined,
          place: String(row.place ?? "").trim() || undefined,
          source: "WEEKLY_PLAN",
          sourceCollectionId: col.id,
          authorName: sub.submittedByName,
          createdAt: sub.submittedAt ?? sub.updatedAt,
        });
      });
    }
  }

  return [...manualEvents, ...weeklyEvents].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return (a.timeOrPeriod ?? "").localeCompare(b.timeOrPeriod ?? "");
  });
}

export function getLatestWeeklyCollectionId(db: GyomusilDatabase): string | undefined {
  const weekly = db.collections
    .filter((c) => c.templateKey === "weekly-plan")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return weekly[0]?.id;
}
