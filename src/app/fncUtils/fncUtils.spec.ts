import { FncUtils } from './fncUtils';

describe('FncUtils CAP italiani', () => {
  it('ripristina gli zeri iniziali persi da Excel o CSV', () => {
    expect(FncUtils.normalizeItalianPostalCode('100', 'Italia', 'RM')).toBe('00100');
    expect(FncUtils.normalizeItalianPostalCode('121', 'IT', 'RM')).toBe('00121');
    expect(FncUtils.normalizeItalianPostalCode('00142', 'Italia', 'RM')).toBe('00142');
  });

  it('non modifica i CAP esteri numerici di quattro cifre', () => {
    expect(FncUtils.normalizeItalianPostalCode('8000', 'Svizzera', 'TI')).toBe('8000');
  });
});
