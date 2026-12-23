import { buildInviteLink, parseInviteCode } from '../invite';

describe('link de convite', () => {
  it('o código sobrevive à ida e volta, também num subcaminho', () => {
    const link = buildInviteLink('https://exemplo.pt/setemei/', 'QURF');
    expect(link).toBe('https://exemplo.pt/setemei/?sala=QURF');
    expect(parseInviteCode(new URL(link).search)).toBe('QURF');
  });
  it('aceita minúsculas e outros parâmetros', () => {
    expect(parseInviteCode('?fbclid=x&sala=qurf')).toBe('QURF');
  });
  it('ignora códigos em falta ou inválidos', () => {
    for (const s of ['', '?sala=', '?sala=AB', '?sala=O0I1', '?outrasala=QURF']) expect(parseInviteCode(s)).toBeNull();
  });
});
