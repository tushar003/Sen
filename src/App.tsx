import { formatINR } from './domain/money';

/** Placeholder until the screens are built (Milestone 2). */
export default function App() {
  return (
    <main className="placeholder">
      <h1>Sen</h1>
      <p>Household expenses, in rupees. Screens are coming next; the ledger logic is ready.</p>
      <p>{formatINR(10000000)}</p>
    </main>
  );
}
