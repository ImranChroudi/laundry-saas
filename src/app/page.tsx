import { redirect } from "next/navigation";

import { redirectIfAuthenticated } from "@/lib/auth/guard";

export default async function Home() {
  await redirectIfAuthenticated();
  redirect("/login");
}