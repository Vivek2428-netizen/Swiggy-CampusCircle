import AdminConsole from "@/components/AdminConsole";
import AdminLogin from "@/components/AdminLogin";
import { isAdmin } from "@/lib/admin";
import { dbReady } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata = { title: "Admin · Swiggy CampusCircle" };

export default async function AdminPage() {
  await dbReady();
  const allowed = await isAdmin();
  return allowed ? <AdminConsole /> : <AdminLogin />;
}
