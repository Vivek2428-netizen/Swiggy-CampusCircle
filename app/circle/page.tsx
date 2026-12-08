import { redirect } from "next/navigation";

// The old "floor circle" screen listed members and invited people into a shared
// bill. That model is gone: orders are personal and each student pays once.
export default function CirclePage() {
  redirect("/store");
}
