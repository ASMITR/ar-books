import { getSessionUser } from "@/lib/firebase/auth-server";
import { adminDb } from "@/lib/firebase/admin";
import { getReferralRewardsByReferrer } from "@/lib/firebase/firestore";
import { ReferralClient } from "@/components/account/ReferralClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Refer a Friend — My Account" };
export const dynamic = "force-dynamic";

export default async function ReferralPage() {
  const user = await getSessionUser();
  if (!user) return null;

  const userDoc  = await adminDb.collection("users").doc(user.uid).get();
  const userData = userDoc.data();

  const referralCode  = userData?.referralCode ?? user.uid.slice(0, 8).toUpperCase();
  const referralCount = userData?.referralCount ?? 0;
  const rewards       = await getReferralRewardsByReferrer(user.uid);
  const baseUrl       = process.env.NEXT_PUBLIC_BASE_URL ?? "https://arbooks.in";
  const referralLink  = `${baseUrl}/register?ref=${referralCode}`;

  return (
    <ReferralClient
      referralCode={referralCode}
      referralLink={referralLink}
      referralCount={referralCount}
      rewards={rewards.map((r) => ({
        id: r.id,
        referredEmail: r.referredEmail,
        couponCode: r.couponCode,
        createdAt: r.createdAt,
      }))}
    />
  );
}
