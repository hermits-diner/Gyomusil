import type { GyomusilDatabase } from "@/types/domain";

export interface NotificationDispatchPayload {
  title: string;
  message: string;
  url?: string;
  recipientEmails?: string[];
  eventType: "DEADLINE" | "SUBSTITUTION" | "SWAP" | "TEST";
}

export interface NotificationDispatchResult {
  emailSent: boolean;
  webhookSent: boolean;
  webhookStatus?: number;
  details: string;
}

export async function dispatchNotification(
  db: GyomusilDatabase,
  payload: NotificationDispatchPayload
): Promise<NotificationDispatchResult> {
  const config = db.notificationConfig;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const targetUrl = payload.url ? (payload.url.startsWith("http") ? payload.url : `${appUrl}${payload.url}`) : appUrl;
  const details: string[] = [];

  let emailSent = false;
  const recipients = Array.from(
    new Set((payload.recipientEmails ?? []).map((e) => e.trim()).filter(Boolean))
  );

  if (recipients.length > 0 && process.env.RESEND_API_KEY) {
    try {
      const fromEmail =
        config?.resendFromEmail?.trim() ||
        process.env.RESEND_FROM_EMAIL ||
        "gyomusil@school.example.kr";
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: recipients,
          subject: `[${db.school.name}] ${payload.title}`,
          text: `${db.school.name} 교무실 알림\n\n${payload.message}\n\n바로가기: ${targetUrl}`,
        }),
      });
      emailSent = resp.ok;
      details.push(resp.ok ? `이메일 발송 성공(${recipients.length}명)` : `이메일 발송 실패(${resp.status})`);
    } catch (err) {
      details.push(`이메일 오류: ${err instanceof Error ? err.message : "unknown"}`);
    }
  } else if (recipients.length > 0) {
    details.push("RESEND_API_KEY 미설정(이메일 생략)");
  }

  let webhookSent = false;
  let webhookStatus: number | undefined;
  const effectiveWebhookUrl =
    (config?.webhookEnabled ? config.webhookUrl?.trim() : "") ||
    process.env.SCHOOL_WEBHOOK_URL?.trim() ||
    "";

  if (effectiveWebhookUrl) {
    try {
      const webhookType = config?.webhookType || "GENERIC";
      const bodyObj =
        webhookType === "GOOGLE_CHAT" || webhookType === "SLACK"
          ? {
              text: `[${db.school.name}] ${payload.title}\n${payload.message}\n${targetUrl}`,
            }
          : {
              schoolName: db.school.name,
              eventType: payload.eventType,
              title: payload.title,
              message: payload.message,
              url: targetUrl,
              sentAt: new Date().toISOString(),
            };

      const resp = await fetch(effectiveWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyObj),
      });
      webhookStatus = resp.status;
      webhookSent = resp.ok;
      details.push(resp.ok ? `웹훅 발송 성공(${webhookType})` : `웹훅 응답 오류(${resp.status})`);
    } catch (err) {
      details.push(`웹훅 오류: ${err instanceof Error ? err.message : "unknown"}`);
    }
  } else {
    details.push("메신저 웹훅 미설정");
  }

  return {
    emailSent,
    webhookSent,
    webhookStatus,
    details: details.join(" · "),
  };
}
