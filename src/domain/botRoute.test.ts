import { classifyMessage } from './botRoute';
import { FOUNDER_LIST } from './__fixtures__/senBot';

test.each([
  ['In January which is my highest spend category?', 'question'],
  ['how much on eating out', 'question'],
  ['Which is bigger', 'question'],
  ['hi', 'greeting'],
  ['Hello!', 'greeting'],
  ['help', 'greeting'],
  [FOUNDER_LIST, 'list'],
  ['Coffee - 488', 'list'],
  ['Whatever 20', 'list'],
])('%s → %s', (text, kind) => {
  expect(classifyMessage(text)).toBe(kind);
});
