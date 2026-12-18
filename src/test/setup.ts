import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'node:util';

// jsdom doesn't provide these, and react-router needs them.
Object.assign(globalThis, { TextEncoder, TextDecoder });
