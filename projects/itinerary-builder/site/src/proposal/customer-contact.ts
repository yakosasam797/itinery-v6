import { publicMediaUrl } from "./customer/customer-data";

export interface CustomerContact {
  name: string;
  role?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  photo?: string;
  languages?: string[];
  hours?: string;
}

export type PlannerContactDetails = { phone: string; email: string };

export function formatPlannerPhone(number: string) {
  return number.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2");
}

export function publicCustomerContact(value: unknown): CustomerContact | undefined {
  if (typeof value !== "object" || !value) return undefined;
  const { name, role, phone, email, whatsapp, photo, languages, hours } = value as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim()) return undefined;

  const address = typeof email === "string" ? email.trim() : "";
  const number = typeof phone === "string" ? phone.trim() : "";
  const whatsappNumber = typeof whatsapp === "string" ? whatsapp.trim() : "";
  const image = publicMediaUrl(photo);
  const speech = Array.isArray(languages) ? languages.slice(0, 8).flatMap((entry) =>
    typeof entry === "string" && entry.trim() ? [entry.trim().slice(0, 40)] : []) : [];
  return {
    name: name.trim().slice(0, 160),
    ...(typeof role === "string" && role.trim() && { role: role.trim().slice(0, 100) }),
    ...(/^[\w.+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address) && address.length <= 254 && { email: address }),
    ...(/^\+?[\d ()-]{7,32}$/.test(number) && /^\d{7,15}$/.test(number.replace(/\D/g, "")) && { phone: formatPlannerPhone(number) }),
    ...(/^\+[1-9]\d{6,14}$/.test(whatsappNumber) && { whatsapp: whatsappNumber }),
    ...(image && { photo: image }),
    ...(speech.length > 0 && { languages: speech }),
    ...(typeof hours === "string" && hours.trim() && { hours: hours.trim().slice(0, 60) }),
  };
}
