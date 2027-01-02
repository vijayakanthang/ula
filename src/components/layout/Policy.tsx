import type { ReactNode } from "react";
import { ArrowUp, UserRound } from "lucide-react";
import s from "@/styles/modules/policy.module.css";

export default function Policy({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const contact = process.env.ULA_CONTACT_EMAIL;
  return (
    <main id="top" className={s.page}>
      <header>
        <a href="/" aria-label="Ula home">
          <img src="/icon.svg" width="32" height="32" alt="" />
          Ula
        </a>
        <a href="/#Account">
          <UserRound size={18} />
          Account
        </a>
      </header>
      <article className="card">
        <nav aria-label="Legal">
          <a
            href="/privacy"
            aria-current={title === "Privacy policy" ? "page" : undefined}
          >
            Privacy policy
          </a>
          <a
            href="/terms"
            aria-current={title === "Terms of use" ? "page" : undefined}
          >
            Terms of use
          </a>
        </nav>
        <h1>{title}</h1>
        {children}
        <h2>Questions or requests</h2>
        {contact ? (
          <p>
            Contact the Ula team at <a href={"mailto:" + contact}>{contact}</a>.
          </p>
        ) : (
          <p>
            Contact the team running this Ula site through the channel where you
            received access. For a public story or trip, use the report control
            in <a href="/explore">Explore</a>.
          </p>
        )}
        <a href="#top">
          <ArrowUp size={16} />
          Back to top
        </a>
      </article>
    </main>
  );
}
