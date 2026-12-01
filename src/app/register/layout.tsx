import { RecaptchaProvider } from "@/components/shared/RecaptchaProvider";

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return <RecaptchaProvider>{children}</RecaptchaProvider>;
}
