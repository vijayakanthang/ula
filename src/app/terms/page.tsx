import { discoverable } from "@/lib/shared/search";
import Policy from "@/components/layout/Policy";
export const metadata = discoverable(
  "/terms",
  "Terms of use · Ula",
  "Review Ula’s rules for trip planning, shared expenses and community participation.",
);
export default function Terms() {
  return (
    <Policy title="Terms of use">
      <p>
        By using Ula you agree to these terms. You must be at least 18 to create
        an account. Keep your credentials, recovery codes and invitations
        secure.
      </p>
      <h2>Planning and expenses</h2>
      <p>
        Confirm travel arrangements, costs, routes and safety with the people
        involved. Ula records expenses and settlements. It does not transfer
        funds, book travel, verify travelers or guarantee that a trip will go
        ahead. Confirm payments only after receiving them.
      </p>
      <h2>Respect other travelers</h2>
      <p>
        Share only material you have the right and permission to use. Get
        consent before publishing personal information or photos. Do not harass,
        impersonate, spam, defraud, share illegal content or try to access other
        people’s private data.
      </p>
      <p>
        You keep your rights to your content and allow us to store, process and
        display it to provide the features you select. Trip leaders can manage
        membership and moderators may hide reported content. Shared history can
        remain after you leave.
      </p>
      <h2>Availability and account closure</h2>
      <p>
        Service and notifications can be interrupted. Keep independent copies of
        important records. To close your account, transfer leadership or delete
        trips as appropriate, leave remaining trips, withdraw requests and use
        Account. These terms do not limit mandatory rights under applicable law.
      </p>
    </Policy>
  );
}
