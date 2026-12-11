import Link from "next/link";
import styles from "../legal.module.css";
import { CONTACT_EMAIL, UPDATED } from "../legal-info";

export const metadata = {
  title: "Terms of use",
  description: "The terms for using the L5 Fitness app.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <>
      <h1>Terms of use</h1>
      <p className={styles.updated}>L5 Fitness · Last updated {UPDATED}</p>
      <p>By using L5 Fitness, you agree to these terms.</p>

      <h2>The service</h2>
      <p>L5 Fitness helps Level5 Fitness members track food, water, steps, weight and workouts, follow plans, and talk to their dietitian and coach. Some features are available only to members whom Level5 Fitness has enrolled.</p>

      <h2>Not medical advice</h2>
      <p>Plans, targets and AI suggestions are general fitness and nutrition guidance. They are not a diagnosis or treatment. Check with a doctor before changing your diet or exercise, especially if you are pregnant or have a medical condition. Stop and get help if you feel unwell.</p>

      <h2>Your account</h2>
      <p>You must be 18 or older. Keep your login private. Give true information so your plan is safe for you.</p>

      <h2>Community rules</h2>
      <p>Be respectful. Do not post anything abusive, hateful, sexual, illegal, or anything that is not yours to share. We may remove content or disable accounts that break these rules.</p>

      <h2>Changes and ending</h2>
      <p>We may change or stop features. You can stop using the app and <Link href="/delete-account">delete your account</Link> at any time.</p>

      <h2>Contact</h2>
      <p>For any question, email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    </>
  );
}
