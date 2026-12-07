import { redirect } from "next/navigation";

// Cases are not part of the console menu any more; an old link goes to the dashboard.
export default function Page() {
  redirect("/dashboard");
}
