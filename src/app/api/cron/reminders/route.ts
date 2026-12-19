import { NextResponse } from "next/server";
import { readDatabase } from "@/lib/store/repository";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const db = readDatabase();
  const now = Date.now();
  const in36Hours = now + 36 * 60 * 60 * 1000;
  const userById = new Map(db.users.map((u) => [u.id, u]));

  const notifications: {
    collectionId: string;
    title: string;
    dueAt: string;
    recipientEmails: string[];
    sent: boolean;
  }[] = [];

  for (const col of db.collections) {
    if (col.status !== "OPEN") continue;
    const dueMs = new Date(col.dueAt).getTime();
    if (!Number.isFinite(dueMs) || dueMs < now || dueMs > in36Hours) continue;

    const subs = db.submissions.filter((s) => s.collectionId === col.id);
    const subByTarget = new Map(subs.map((s) => [s.targetId, s]));
    const emailSet = new Set<string>();

    for (const t of col.targets) {
      const sub = subByTarget.get(t.id);
      if (sub && sub.status !== "DRAFT" && sub.status !== "REJECTED") continue;
      if (t.userId) {
        const u = userById.get(t.userId);
        if (u?.isActive) emailSet.add(u.email);
      } else if (t.orgUnitId) {
        for (const u of db.users) {
          if (u.isActive && u.orgUnitIds.includes(t.orgUnitId)) {
            emailSet.add(u.email);
          }
        }
      }
    }

    const recipients = Array.from(emailSet);
    let sent = false;

    if (recipients.length > 0 && process.env.RESEND_API_KEY) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || "gyomusil@school.example.kr",
          to: recipients,
          subject: `[교무실 마감 알림] ${col.title}`,
          text: `${db.school.name} 교무실 취합 마감 안내입니다.\n\n제목: ${col.title}\n마감일시: ${col.dueAt}\n제출 링크: ${appUrl}/collections/${col.id}`,
        }),
      });
      sent = resp.ok;
    }

    notifications.push({
      collectionId: col.id,
      title: col.title,
      dueAt: col.dueAt,
      recipientEmails: recipients,
      sent,
    });
  }

  return NextResponse.json({
    checkedAt: new Date(now).toISOString(),
    emailProviderConfigured: Boolean(process.env.RESEND_API_KEY),
    notifications,
  });
}
