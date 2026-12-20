import { NextResponse } from "next/server";
import { dispatchNotification } from "@/lib/notifications/dispatcher";
import { readDatabase } from "@/lib/store/repository";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const db = await readDatabase();
  const now = Date.now();
  const in36Hours = now + 36 * 60 * 60 * 1000;
  const userById = new Map(db.users.map((u) => [u.id, u]));

  const notifications: {
    collectionId: string;
    title: string;
    dueAt: string;
    recipientEmails: string[];
    emailSent: boolean;
    webhookSent: boolean;
    details: string;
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
    if (recipients.length === 0) continue;

    const shouldNotify = db.notificationConfig?.notifyOnDeadline !== false;
    const result = shouldNotify
      ? await dispatchNotification(db, {
          eventType: "DEADLINE",
          title: `[마감 임박] ${col.title}`,
          message: `미제출 대상 ${recipients.length}명 대상 마감 안내입니다.\n마감일시: ${col.dueAt}`,
          url: `/collections/${col.id}`,
          recipientEmails: recipients,
        })
      : { emailSent: false, webhookSent: false, details: "마감 알림 비활성화됨" };

    notifications.push({
      collectionId: col.id,
      title: col.title,
      dueAt: col.dueAt,
      recipientEmails: recipients,
      emailSent: result.emailSent,
      webhookSent: result.webhookSent,
      details: result.details,
    });
  }

  return NextResponse.json({
    checkedAt: new Date(now).toISOString(),
    emailProviderConfigured: Boolean(process.env.RESEND_API_KEY),
    webhookConfigured: Boolean(
      (db.notificationConfig?.webhookEnabled && db.notificationConfig.webhookUrl) ||
        process.env.SCHOOL_WEBHOOK_URL
    ),
    notifications,
  });
}
