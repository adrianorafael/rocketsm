/**
 * Certificados de teste gerados na hora pelo `openssl` (spec 0020, seção 20,
 * R0207-05): nenhuma chave entra no repositório, e nada depende do
 * `openssl.cnf` do sistema. Cada chamada escreve a própria configuração
 * (`basicConstraints`, `keyUsage` e, na folha, `subjectAltName` e
 * `extendedKeyUsage` explícitos) e roda o `openssl` com `-config` e
 * `OPENSSL_CONF` apontando para ela: o teste passa igual com
 * `OPENSSL_CONF=/dev/null` no ambiente ou com outro `openssl.cnf`.
 */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Os caminhos da chave e do certificado gerados. */
export type ParDeCertificado = { chave: string; certificado: string };

function configuracao(pasta: string, nome: string, dns: string): string {
  const arquivo = join(pasta, `${nome}.cnf`);
  writeFileSync(arquivo, [
    '[req]', 'distinguished_name = dn', 'prompt = no', '',
    '[dn]', `CN = ${nome}`, '',
    '[ca]', 'basicConstraints = critical,CA:TRUE', 'keyUsage = critical,keyCertSign,cRLSign', 'subjectKeyIdentifier = hash', '',
    '[folha]', 'basicConstraints = critical,CA:FALSE', 'keyUsage = critical,digitalSignature', 'extendedKeyUsage = serverAuth',
    `subjectAltName = DNS:${dns}`, 'subjectKeyIdentifier = hash', 'authorityKeyIdentifier = keyid', '',
  ].join('\n'));
  return arquivo;
}

function openssl(argumentos: string[], cnf: string): void {
  const r = spawnSync('openssl', argumentos, { encoding: 'utf8', env: { ...process.env, OPENSSL_CONF: cnf } });
  if (r.status !== 0) throw new Error(`openssl falhou: ${r.stderr}`);
}

const CHAVE_EC = ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes'];

/** Uma CA autoassinada (`CA:TRUE`, `keyCertSign`), válida por 2 dias. */
export function gerarCa(pasta: string, nome: string): ParDeCertificado {
  const cnf = configuracao(pasta, nome, 'nao-usado.invalid');
  const chave = join(pasta, `${nome}.key`);
  const certificado = join(pasta, `${nome}.crt`);
  openssl(['req', '-x509', '-config', cnf, '-extensions', 'ca', ...CHAVE_EC, '-keyout', chave, '-out', certificado, '-days', '2'], cnf);
  return { chave, certificado };
}

/** Um certificado de servidor (`CA:FALSE`, `serverAuth`) para o nome `dns`, assinado pela CA. */
export function gerarFolha(pasta: string, nome: string, ca: ParDeCertificado, dns: string): ParDeCertificado {
  const cnf = configuracao(pasta, nome, dns);
  const chave = join(pasta, `${nome}.key`);
  const pedido = join(pasta, `${nome}.csr`);
  const certificado = join(pasta, `${nome}.crt`);
  openssl(['req', '-new', '-config', cnf, ...CHAVE_EC, '-keyout', chave, '-out', pedido], cnf);
  openssl(['x509', '-req', '-in', pedido, '-CA', ca.certificado, '-CAkey', ca.chave, '-set_serial', `0x${randomBytes(8).toString('hex')}`,
    '-days', '2', '-extfile', cnf, '-extensions', 'folha', '-out', certificado], cnf);
  return { chave, certificado };
}
