import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getLanguage } from "@/lib/i18n/server";
import { translate } from "@/lib/i18n/dictionaries";
import { authorizedClient, DatabaseError } from "@/modules/wine-database/server/repository";
import { AccountSecurity } from "./components/account-security";
import "./styles.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: translate(await getLanguage(), "Account security"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function AccountSecurityPage() {
  try {
    await authorizedClient();
  } catch (error) {
    if (error instanceof DatabaseError && error.code === "auth") redirect("/sign-in");
    if (error instanceof DatabaseError && error.code === "forbidden") redirect("/sign-in?error=unapproved");
    redirect("/sign-in?error=unavailable");
  }
  return <AccountSecurity />;
}
