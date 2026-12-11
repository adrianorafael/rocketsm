// Quando a falha definitiva marca o canal "com problema" (spec 0017 RF-Z12,
// correção R0017-09): só a falha atribuível ao endereço.
import { describe, expect, test } from 'vitest';
import { falhaDoEndereco } from '@/lib/dominio/notificacoes/canal-com-problema';

describe('falhaDoEndereco', () => {
  test('campo inválido da requisição fala do endereço', () => {
    expect(falhaDoEndereco('resend:400:validation_error')).toBe(true);
  });
  test.each([
    'resend:401:validation_error', 'resend:401:missing_api_key', 'resend:403:validation_error', // scan-secrets:allow (códigos de erro do provedor, sem segredo)
    'resend:403:restricted_api_key', 'resend:422:missing_required_field', 'resend:200:sem_id', // scan-secrets:allow (códigos de erro do provedor, sem segredo)
    'resend:429:daily_quota_exceeded', 'resend:500:application_error', 'resend:rede', 'resend:tempo_esgotado',
    'resend:excecao', 'teams:excecao', '',
  ])('%s é do provedor ou da configuração', (codigo) => {
    expect(falhaDoEndereco(codigo)).toBe(false);
  });
});
