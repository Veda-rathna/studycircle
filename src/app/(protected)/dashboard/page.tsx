import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getStudentDashboardData } from "@/lib/analytics-service";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?callbackUrl=/dashboard");

  const data = await getStudentDashboardData(user.id);
  if (!data) redirect("/login");

  return <DashboardClient userName={user.name} data={data} />;
}
