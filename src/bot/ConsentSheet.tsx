import { Link } from 'react-router';
import { Sheet } from './Sheet';

/** C1: asked once per phone, before the first screenshot leaves it. Cancel sends nothing. */
export function ConsentSheet({ picture, onSend, onCancel }: { picture: string; onSend: () => void; onCancel: () => void }) {
  return (
    <Sheet title="Send this to be read?" onClose={onCancel}>
      <img className="consent-thumb" src={picture} alt="Your screenshot" />
      <p>To read a screenshot, Sen sends the picture to OpenAI. Sen doesn't keep it.</p>
      <p className="muted">Crop out anything you don't want to share first.</p>
      <button type="button" className="btn" onClick={onSend}>
        Send screenshot
      </button>
      <button type="button" className="btn alt" onClick={onCancel}>
        Cancel
      </button>
      <Link to="/about" className="link center-link">
        How Sen uses your data →
      </Link>
    </Sheet>
  );
}
