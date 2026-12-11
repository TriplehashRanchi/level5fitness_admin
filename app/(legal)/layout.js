import Image from "next/image";
import Link from "next/link";
import styles from "./legal.module.css";
import { CONTACT_EMAIL } from "./legal-info";

// Public pages for members, Google Play and anyone else: no sign-in needed.

export default function LegalLayout({ children }) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="L5 Fitness home">
          <Image src="/icon.png" alt="" width={36} height={36} />
          <span>L5 FITNESS</span>
        </Link>
      </header>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <Link href="/privacy">Privacy policy</Link>
        <Link href="/terms">Terms of use</Link>
        <Link href="/delete-account">Delete your account</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
      </footer>
    </div>
  );
}
