import { discoverable } from "../search";
import Policy from "../Policy";
export const metadata = discoverable(
  "/privacy",
  "Privacy policy · Ula",
  "Learn how Ula handles login, private trips, shared albums and public travelogues.",
);
export default function Privacy() {
  return (
    <Policy title="Privacy policy">
      <p>
        Ula helps adults plan trips together. This notice covers the Ula site,
        including the sample trip.
      </p>
      <h2>On your device</h2>
      <p>
        The sample trip, packing preferences and queued edits can stay in your
        browser. We use a session cookie to keep you signed in. Sync edits
        before clearing site data. On a shared device, sign out and clear site
        data when finished.
      </p>
      <h2>What we store and why</h2>
      <p>
        We store your birth date privately to check that you are at least 18. It
        is not shared with travellers. We use your profile, hashed username or
        email identifier, session and sign-in records to manage access and
        prevent abuse. We store a password hash only for accounts with a Ula
        password. Google sign-up uses your verified email and suggests a display
        name from your Google profile. If you link a provider, we use its
        identifier to recognize you. We process your address or phone number to
        send codes. When you enable push we store a browser subscription to
        deliver alerts.
      </p>
      <p>
        Netlify hosts the site and shared data and may process network
        information such as your IP address. Depending on the features you use,
        Google and, when enabled, Supabase handle Google sign-in, Twilio handles
        SMS verification, Resend delivers email and your browser vendor delivers
        push alerts. Loading embedded maps sends requests to OpenStreetMap.
      </p>
      <h2>Conversations</h2>
      <p>
        Travelogue replies are public. Personal chat is available between public
        profiles that follow each other. Blocking, hiding a profile or
        unfollowing prevents access to the conversation. Restoring mutual access
        can make earlier messages visible again. We keep up to 500 sent messages
        per person across personal chats. Deleting your account removes your
        sent personal messages. Personal messages are stored on the server and
        are not end-to-end encrypted.
      </p>
      <h2>Who can see trip data</h2>
      <p>
        Trip members can see shared plans, messages, group expenses, attached
        receipts and album photos. Personal expenses are private to you. People
        with invitation links may preview or join a trip. Keep claim links
        private.
      </p>
      <p>
        Open trips and published stories can be viewed publicly. Check your
        publishing choices for names and photos. Withdrawing consent or
        unpublishing cannot erase copies others have saved. Moderators can
        review reports.
      </p>
      <h2>Your controls and retention</h2>
      <p>
        Use Account to edit your profile, export data or delete your account
        after leaving trips and withdrawing requests. Leaving removes your
        personal expenses and withdraws photo publication consent. Shared
        records, names in history, messages and private album photos can remain
        with the group until deleted. Ask the trip leader about shared records
        before leaving.
      </p>
      <p>
        Session cookies last up to 30 days. Reset codes expire after ten
        minutes. Expiry stops use but does not guarantee immediate deletion of
        technical records. You can disable alerts in Notifications or browser
        settings.
      </p>
    </Policy>
  );
}
