import { RecaptchaProvider } from "@/components/shared/RecaptchaProvider";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <RecaptchaProvider>{children}</RecaptchaProvider>;
}
