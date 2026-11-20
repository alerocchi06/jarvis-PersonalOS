// Decimali di una cifra in euro: nessuno se è tonda ("€ 1.000"), sempre
// due se non lo è ("€ 494,50", mai "€ 494,5" — che sembra un numero
// qualunque, non un importo). Da passare a toLocaleString.
export function fractionDigits(n) {
  const whole = Math.abs(n) % 1 < 0.005;
  return whole
    ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
}
