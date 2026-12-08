import { redirect } from "next/navigation";

// The ops wall used to be a public page listing every student's live order.
// That is a privacy hole, not a feature: operations is an admin surface, so
// this route now simply sends staff to the password-gated console.
export default function OpsPage() {
  redirect("/admin");
}
