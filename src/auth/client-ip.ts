import { isIP } from 'node:net';

export class InvalidClientIpError extends TypeError {
  constructor() {
    super('A valid client IP address is required.');
    this.name = 'InvalidClientIpError';
  }
}

export class InvalidForwardedHeaderError extends TypeError {
  constructor() {
    super('The forwarded client IP header is invalid.');
    this.name = 'InvalidForwardedHeaderError';
  }
}

interface ParsedIp {
  address: string;
  version: 4 | 6;
  value: bigint;
}

export interface ForwardedIpHeaders {
  forwarded?: string;
  xForwardedFor?: string;
}

const MAX_FORWARDED_HEADER_BYTES = 4 * 1024;
const MAX_FORWARDED_HOPS = 10;

export function normalizeIpAddress(value: string): string {
  if (value.includes('%') || isIP(value) === 0) {
    throw new InvalidClientIpError();
  }

  if (isIP(value) === 4) {
    return value
      .split('.')
      .map((octet) => String(Number(octet)))
      .join('.');
  }

  const address = value.toLowerCase();
  const halves = address.split('::');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const last =
    right.length > 0 ? right[right.length - 1] : left[left.length - 1];

  if (last?.includes('.')) {
    const octets = last.split('.').map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16);
    const low = ((octets[2] << 8) | octets[3]).toString(16);

    if (right.length > 0) right.splice(right.length - 1, 1, high, low);
    else left.splice(left.length - 1, 1, high, low);
  }

  const groups =
    halves.length === 2
      ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
      : left;

  if (
    groups.length !== 8 ||
    groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))
  ) {
    throw new InvalidClientIpError();
  }

  const expanded = groups.map((group) => Number.parseInt(group, 16));

  if (
    expanded.slice(0, 5).every((group) => group === 0) &&
    expanded[5] === 0xffff
  ) {
    const high = expanded[6];
    const low = expanded[7];
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join('.');
  }

  let bestStart = -1;
  let bestLength = 1;

  for (let index = 0; index < expanded.length;) {
    if (expanded[index] !== 0) {
      index += 1;
      continue;
    }

    let end = index;
    while (end < expanded.length && expanded[end] === 0) end += 1;

    if (end - index > bestLength) {
      bestStart = index;
      bestLength = end - index;
    }

    index = end;
  }

  if (bestStart === -1) {
    return expanded.map((group) => group.toString(16)).join(':');
  }

  const before = expanded
    .slice(0, bestStart)
    .map((group) => group.toString(16))
    .join(':');
  const after = expanded
    .slice(bestStart + bestLength)
    .map((group) => group.toString(16))
    .join(':');

  return `${before}::${after}`;
}

function parseIp(value: string): ParsedIp {
  const address = normalizeIpAddress(value);
  const version = isIP(address) as 4 | 6;

  if (version === 4) {
    const numeric = address
      .split('.')
      .reduce((result, octet) => (result << 8n) | BigInt(octet), 0n);
    return { address, version, value: numeric };
  }

  const halves = address.split('::');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves[1] ? halves[1].split(':') : [];
  const groups =
    halves.length === 2
      ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
      : left;
  const numeric = groups.reduce(
    (result, group) => (result << 16n) | BigInt(Number.parseInt(group, 16)),
    0n,
  );

  return { address, version, value: numeric };
}

function parseCidr(cidr: string): { ip: ParsedIp; prefix: number } {
  const parts = cidr.split('/');
  if (parts.length > 2 || parts[0].length === 0) {
    throw new TypeError('Trusted proxy CIDR configuration is invalid.');
  }

  const ip = parseIp(parts[0]);
  const maximum = ip.version === 4 ? 32 : 128;
  const prefix = parts.length === 1 ? maximum : Number.parseInt(parts[1], 10);

  if (
    !Number.isInteger(prefix) ||
    String(prefix) !== (parts[1] ?? String(prefix)) ||
    prefix < 0 ||
    prefix > maximum
  ) {
    throw new TypeError('Trusted proxy CIDR configuration is invalid.');
  }

  return { ip, prefix };
}

function isWithinCidr(
  candidate: ParsedIp,
  network: { ip: ParsedIp; prefix: number },
): boolean {
  if (candidate.version !== network.ip.version) return false;

  const bits = candidate.version === 4 ? 32n : 128n;
  const shift = bits - BigInt(network.prefix);
  return candidate.value >> shift === network.ip.value >> shift;
}

function isTrustedProxy(address: string, trustedCidrs: string[]): boolean {
  const candidate = parseIp(address);
  const networks = trustedCidrs.map((cidr) => parseCidr(cidr));
  return networks.some((network) => isWithinCidr(candidate, network));
}

function parseForwardedForValue(rawValue: string): string {
  let value = rawValue.trim();

  if (value.startsWith('"') && value.endsWith('"')) {
    value = value.slice(1, -1);
  }

  if (value.startsWith('[')) {
    const closingBracket = value.indexOf(']');
    if (closingBracket < 0) throw new InvalidForwardedHeaderError();

    const address = value.slice(1, closingBracket);
    const suffix = value.slice(closingBracket + 1);
    if (suffix !== '' && !/^:\d{1,5}$/.test(suffix)) {
      throw new InvalidForwardedHeaderError();
    }
    return normalizeForwardedAddress(address);
  }

  if (isIP(value) !== 0) return normalizeForwardedAddress(value);

  const lastColon = value.lastIndexOf(':');
  if (lastColon > 0 && /^\d{1,5}$/.test(value.slice(lastColon + 1))) {
    const address = value.slice(0, lastColon);
    if (isIP(address) === 4) return normalizeForwardedAddress(address);
  }

  throw new InvalidForwardedHeaderError();
}

function normalizeForwardedAddress(value: string): string {
  try {
    return normalizeIpAddress(value);
  } catch {
    throw new InvalidForwardedHeaderError();
  }
}

function parseXForwardedFor(header: string): string[] {
  return header.split(',').map((entry) => {
    if (entry.trim().length === 0) throw new InvalidForwardedHeaderError();
    return parseForwardedForValue(entry);
  });
}

function parseForwarded(header: string): string[] {
  return header.split(',').map((element) => {
    const parameters = element.split(';');
    const forParameters = parameters.filter((parameter) =>
      /^\s*for\s*=/i.test(parameter),
    );

    if (forParameters.length !== 1) throw new InvalidForwardedHeaderError();

    const rawValue = forParameters[0].slice(forParameters[0].indexOf('=') + 1);
    return parseForwardedForValue(rawValue);
  });
}

export function resolveClientIp(
  remoteAddress: string,
  headers: ForwardedIpHeaders,
  trustedProxyCidrs: string[],
): string {
  const peer = normalizeIpAddress(remoteAddress);

  if (
    trustedProxyCidrs.length === 0 ||
    !isTrustedProxy(peer, trustedProxyCidrs)
  ) {
    return peer;
  }

  const hasForwarded = headers.forwarded !== undefined;
  const hasXForwardedFor = headers.xForwardedFor !== undefined;

  if (hasForwarded && hasXForwardedFor) {
    throw new InvalidForwardedHeaderError();
  }

  const header = hasForwarded ? headers.forwarded : headers.xForwardedFor;
  if (header === undefined) return peer;
  if (header.length === 0) throw new InvalidForwardedHeaderError();

  if (Buffer.byteLength(header, 'utf8') > MAX_FORWARDED_HEADER_BYTES) {
    throw new InvalidForwardedHeaderError();
  }

  const chain = headers.forwarded
    ? parseForwarded(header)
    : parseXForwardedFor(header);

  if (chain.length === 0 || chain.length > MAX_FORWARDED_HOPS) {
    throw new InvalidForwardedHeaderError();
  }

  let clientAddress = peer;

  for (let index = chain.length - 1; index >= 0; index -= 1) {
    if (!isTrustedProxy(clientAddress, trustedProxyCidrs)) break;
    clientAddress = chain[index];
  }

  return clientAddress;
}

/**
 * Reads the explicitly trusted proxy allowlist. An absent or blank value means
 * no proxy is trusted; malformed entries fail application startup.
 */
export function parseTrustedProxyCidrs(value: string | undefined): string[] {
  if (value === undefined || value.trim().length === 0) return [];

  const cidrs = value.split(',').map((entry) => entry.trim());

  if (cidrs.some((cidr) => cidr.length === 0)) {
    throw new TypeError('Trusted proxy CIDR configuration is invalid.');
  }

  for (const cidr of cidrs) parseCidr(cidr);

  return [...new Set(cidrs)];
}
