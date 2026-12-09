import { isAcceptablePin } from './pin-rules';

describe('isAcceptablePin', () => {
  it('accepts 4 to 6 digits that are not trivial', () => {
    for (const pin of ['2580', '1357', '90210', '482913', '1122']) {
      expect(isAcceptablePin(pin)).toBe(true);
    }
  });

  it('rejects other lengths, non-digits, repeats and ladders', () => {
    for (const pin of [
      '123',
      '1234567',
      '12a4',
      ' 2580',
      '0000',
      '777777',
      '1234',
      '4321',
      '012345',
      '98765',
    ]) {
      expect(isAcceptablePin(pin)).toBe(false);
    }
  });
});
