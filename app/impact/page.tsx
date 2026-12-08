import { redirect } from "next/navigation";

// Business-model material belongs in the pitch deck, not in a student's
// ordering app. Keep the URL working, but send it to the product guide.
export default function ImpactPage() {
  redirect("/docs");
}
