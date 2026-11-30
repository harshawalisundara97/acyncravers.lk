import "server-only";
import { auditEntry, type AuditAction, type AuditActor, type AuditTarget } from "./rules";

type AuditClient = { adminAuditLog: { create: (args: { data: ReturnType<typeof auditEntry> }) => Promise<unknown> } };

/** Write an audit row with the same client (transaction) as the change it records. */
export function recordAudit(
  client: AuditClient,
  actor: AuditActor,
  action: AuditAction,
  target: AuditTarget,
  note?: string | null,
) {
  return client.adminAuditLog.create({ data: auditEntry(actor, action, target, note) });
}
