/// <reference types="vitest/globals" />
import { generateTotp, otpauthUri, verifyTotp } from '../totp.service';

const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('TOTP', () => {
  it('генерирует код по RFC 6238 (усечение до 6 цифр)', () => {
    expect(generateTotp(RFC_SECRET, 59_000)).toBe('287082');
    expect(generateTotp(RFC_SECRET, 1_111_111_109_000)).toBe('081804');
  });

  it('проверяет код в пределах окна и отвергает чужие', () => {
    const code = generateTotp(RFC_SECRET, 59_000);
    expect(verifyTotp(RFC_SECRET, code, 59_000)).toBe(true);
    expect(verifyTotp(RFC_SECRET, '000000', 59_000)).toBe(false);
    expect(verifyTotp(RFC_SECRET, 'неверный', 59_000)).toBe(false);
  });

  it('формирует корректный otpauth-uri', () => {
    const uri = otpauthUri(RFC_SECRET, 'anya');
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    expect(uri).toContain(`secret=${RFC_SECRET}`);
    expect(uri).toContain('issuer=Wishlist');
    expect(uri).toContain('digits=6');
  });
});
