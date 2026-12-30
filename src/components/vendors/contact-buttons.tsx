import { MessageCircle, Phone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatMobile, whatsappHref } from "@/lib/vendors/contact";

/** WhatsApp (message already written) and call buttons for one number. `name` says who answers, for screen readers. */
export function ContactButtons({ phone, name, message }: { phone: string; name: string; message: string }) {
  const className = buttonVariants({ variant: "outline", className: "h-11 px-4" });
  return (
    <div className="flex flex-wrap gap-2">
      <a href={whatsappHref(phone, message)} target="_blank" rel="noreferrer noopener" aria-label={`WhatsApp ${name}`} className={className}>
        <MessageCircle aria-hidden /> WhatsApp
      </a>
      <a href={`tel:${phone}`} aria-label={`Call ${name} on ${formatMobile(phone)}`} className={className}>
        <Phone aria-hidden /> {formatMobile(phone)}
      </a>
    </div>
  );
}
