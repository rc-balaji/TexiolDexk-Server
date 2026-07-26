const BODY_LENGTH = 11;
const DEVICE_ID_LENGTH = 12;

export function normalizeDeviceId(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatDeviceId(value: string): string {
  const digits = normalizeDeviceId(value);
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
}

export function luhnCheckDigit(body: string): number {
  if (!/^\d+$/.test(body)) {
    throw new Error("Device ID body must contain only digits");
  }

  let sum = 0;
  let shouldDouble = true;
  for (let index = body.length - 1; index >= 0; index -= 1) {
    let digit = Number(body[index]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidDeviceId(value: string): boolean {
  const digits = normalizeDeviceId(value);
  if (!/^\d{12}$/.test(digits)) return false;
  const body = digits.slice(0, BODY_LENGTH);
  return Number(digits[DEVICE_ID_LENGTH - 1]) === luhnCheckDigit(body);
}

export function createRandomDeviceId(): string {
  const random = new Uint8Array(8);
  crypto.getRandomValues(random);

  let value = 0n;
  for (const byte of random) value = (value << 8n) | BigInt(byte);

  const minimum = 10_000_000_000n;
  const range = 90_000_000_000n;
  const body = (minimum + (value % range)).toString().padStart(BODY_LENGTH, "0");
  return `${body}${luhnCheckDigit(body)}`;
}
