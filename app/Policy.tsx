import type { ReactNode } from "react";
export default function Policy({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const contact = process.env.ULA_CONTACT_EMAIL;
  return (
    <article
      className="card stack"
      style={{
        maxWidth: 720,
        margin: "4vh auto",
        padding: "clamp(20px,5vw,48px)",
        overflowWrap: "anywhere",
        lineHeight: 1.7,
      }}
    >
      <a href="/#Account" style={{ color: "var(--orange)" }}>
        ← Ula · Account
      </a>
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
          received access. For a public story or trip, use the report control in
          Explore.
        </p>
      )}
      <div className="row">
        <a href="/privacy">Privacy policy</a>
        <a href="/terms">Terms of use</a>
      </div>
    </article>
  );
}
