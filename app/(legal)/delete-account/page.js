import styles from "../legal.module.css";
import { CONTACT_EMAIL, UPDATED } from "../legal-info";

export const metadata = {
  title: "Delete your account",
  description: "How to delete your L5 Fitness account and all of its data.",
  robots: { index: true, follow: true },
};

export default function DeleteAccountPage() {
  return (
    <>
      <h1>Delete your L5 Fitness account</h1>
      <p className={styles.updated}>L5 Fitness · Last updated {UPDATED}</p>
      <p>You can delete your L5 Fitness account and all of its data at any time.</p>

      <h2>In the app</h2>
      <ol>
        <li>Open L5 Fitness and sign in.</li>
        <li>Go to <b>Settings</b>.</li>
        <li>Tap <b>Delete account</b> and confirm.</li>
      </ol>

      <h2>Without the app</h2>
      <p>If you can no longer open the app, email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from the email address on your account and ask us to delete it. We will do so within 7 days.</p>

      <h2>What is deleted</h2>
      <p>Your profile, body and health data, meals and photos, water, steps, workouts, check-ins, plans, messages, community posts, points, bookings and consents are deleted from our systems right away. Copies in backups are removed as those backups expire. We keep only a record that the account was deleted, so that it cannot sign back in by mistake.</p>
    </>
  );
}
