import { RecaptchaProvider } from "@/components/shared/RecaptchaProvider";

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return <RecaptchaProvider>{children}</RecaptchaProvider>;
}
