import Link from "next/link";
import styles from "../legal.module.css";
import { CONTACT_EMAIL, UPDATED } from "../legal-info";

export const metadata = {
  title: "Privacy policy",
  description: "How the L5 Fitness app collects, uses and protects your data.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className={styles.updated}>L5 Fitness · Last updated {UPDATED}</p>
      <p>L5 Fitness is the members&apos; app of Level5 Fitness. This policy explains what we collect, why, who we share it with, and the choices you have. We do not sell your data and we do not show ads.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account:</b> your name, email address and profile photo, from email sign-up or Google / Apple sign-in.</li>
        <li><b>Body and health profile:</b> sex, date of birth, height, weight and target weight, goal, activity level, diet type, allergies, and any medical notes you choose to add. We also collect your body measurements and weight history.</li>
        <li><b>Daily logs:</b> meals (including meal photos you take or choose), water, workouts, daily check-ins (for example sleep, mood and alcohol), your plan and targets, points and badges.</li>
        <li><b>Steps:</b> if you allow it, we read your daily step count from Health Connect (Android) or Apple Health (iPhone). We only read steps and we never write to these services.</li>
        <li><b>Messages and community:</b> chats with your dietitian, staff and the AI coach; community and group messages; stories, pictures or videos you post; and cheers.</li>
        <li><b>Calls and bookings:</b> class bookings and call appointments. A call is recorded only if you have agreed to recording.</li>
        <li><b>Location you type:</b> your city and state, and whether you go to a gym. We do not use GPS.</li>
        <li><b>Device:</b> a notification token so we can send you reminders, and basic technical logs (time, address of the request and whether it worked) to keep the service secure.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To run your account and show your progress, plans and targets.</li>
        <li>So your assigned dietitian and the Level5 Fitness staff can coach you. You can stop sharing your profile with your dietitian in Settings.</li>
        <li>To write personal suggestions and plans with our AI coach.</li>
        <li>To send reminders and notifications you can switch off.</li>
        <li>To run community features and the leaderboard, only if you have joined them.</li>
        <li>To keep the service safe and fix problems.</li>
      </ul>

      <h2>Who we share it with</h2>
      <p>We share data only with the services that run the app for us, and only for that purpose:</p>
      <ul>
        <li><b>Google Firebase:</b> sign-in and push notifications.</li>
        <li><b>OpenAI:</b> the AI coach and meal-photo reading. The messages, photos and profile details needed for a reply are sent to OpenAI to produce it.</li>
        <li><b>Our hosting and storage providers:</b> our servers, database and photo storage.</li>
        <li><b>Google Health Connect / Apple Health:</b> only to read your steps, on your device, when you allow it.</li>
      </ul>
      <p>Other members see only what you post in a community, and your community name and points if you join the leaderboard. We disclose data to the authorities only when the law requires it.</p>

      <h2>Security</h2>
      <p>Data is sent over encrypted connections (HTTPS). Access by staff is limited to the members they look after, and access to member data is logged.</p>

      <h2>How long we keep it</h2>
      <p>We keep your data while your account is open. When you delete your account, we remove your data and files from our systems at once. Copies in backups are removed as those backups expire.</p>

      <h2>Your choices and rights</h2>
      <ul>
        <li><b>See and download</b> a copy of your data: Settings → Download my data.</li>
        <li><b>Change your consent</b> for health data, wearables, call recording, community and marketing at any time in Settings.</li>
        <li><b>Correct</b> your profile in the app.</li>
        <li><b>Delete your account</b> and all your data: Settings → Delete account, or see <Link href="/delete-account">how to delete your account</Link>.</li>
      </ul>
      <p>L5 Fitness is for adults (18 and over). It is not medical advice; talk to a doctor about any medical condition.</p>

      <h2>Contact</h2>
      <p>For any privacy question or request, email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
      <p>We may update this policy. If the changes are important, we will tell you in the app.</p>
    </>
  );
}
