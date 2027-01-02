import { useNavigate } from 'react-router';
import { BackIcon } from '../ui/icons';

/** /about: what Sen keeps and who sees it, in plain words. Reached from Start and from Family. */
export function About() {
  const navigate = useNavigate();
  return (
    <main className="flow about">
      <title>About your data · Sen</title>
      <button type="button" className="icon" aria-label="Back" style={{ marginLeft: -10 }} onClick={() => navigate(-1)}>
        <BackIcon />
      </button>
      <h1>About your data</h1>
      <p>
        Sen is made by <b>Sen Inc</b>. Contact:{' '}
        <span className="placeholder" data-placeholder="contact">
          [CONTACT DETAILS — placeholder, to be provided]
        </span>
        .
      </p>
      <section>
        <h2>What Sen keeps</h2>
        <p>Your family’s name, the first names you type, and the entries you add (amount, category, date, who paid, how, and any note).</p>
      </section>
      <section>
        <h2>What Sen doesn’t ask for</h2>
        <p>
          Phone number, email, bank details or passwords. Sen does not read your SMS or bank accounts. If you send Sen a payment
          screenshot, the picture goes to OpenAI to read the payment. Sen doesn’t keep it.
        </p>
      </section>
      <section>
        <h2>Who else handles your data</h2>
        <p>
          OpenAI reads the payment screenshots you choose to send to Sen, and nothing else. Typed lists are read on your phone.{' '}
          <a className="link inline" href="https://openai.com/policies/privacy-policy" target="_blank" rel="noreferrer">
            OpenAI’s privacy policy
          </a>
        </p>
      </section>
      <section>
        <h2>Who sees it</h2>
        <p>Everyone who joins your family with the code sees every entry and can change or delete it. Sen has no private entries.</p>
      </section>
      <section>
        <h2>Where it’s kept</h2>
        <p>On Sen’s server, so every phone sees the same numbers. Sen needs the internet to save.</p>
      </section>
      <section>
        <h2>Taking it with you</h2>
        <p>Family › Download all entries gives you a file that opens in Excel or Google Sheets.</p>
      </section>
      <section>
        <h2>Leaving</h2>
        <p>Family › Sign out this phone removes this phone. To delete your family’s data, contact Sen Inc at the address above.</p>
      </section>
    </main>
  );
}
