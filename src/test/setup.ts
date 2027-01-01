import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';

// jsdom doesn't provide these, and react-router needs them.
Object.assign(globalThis, { TextEncoder, TextDecoder });

// jsdom has no PointerEvent, so pointer events in tests would lose their
// coordinates. Browsers have it; this stand-in is a MouseEvent with a pointerId.
if (typeof window !== 'undefined' && !('PointerEvent' in window)) {
  class PointerEventStandIn extends MouseEvent {
    readonly pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  }
  (window as unknown as { PointerEvent: typeof MouseEvent }).PointerEvent = PointerEventStandIn;
}
