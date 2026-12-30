import { Label } from "@/components/ui/label";
import { textareaClass } from "@/components/vendors/vendor-application-form";

/** Required reason for an admin decision (5–500 characters, checked again on the server). */
export function ReasonField({ id, label }: { id: string; label: string }) {
  return (
    <div className="w-full space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <textarea id={id} name="reason" rows={2} required minLength={5} maxLength={500} className={textareaClass} />
    </div>
  );
}
