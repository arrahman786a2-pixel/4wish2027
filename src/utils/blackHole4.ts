/**
 * Black Hole Number 4 mathematical engine in English.
 * Counting only letters (A-Z), every English word or phrase inevitably
 * collapses into 4 ("FOUR" has 4 letters) and loops there forever.
 */

export interface BlackHoleStep {
  word: string;
  letterCount: number;
  isBlackHole: boolean;
}

const ONES = [
  'ZERO',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
];

const TENS = [
  '',
  '',
  'TWENTY',
  'THIRTY',
  'FORTY',
  'FIFTY',
  'SIXTY',
  'SEVENTY',
  'EIGHTY',
  'NINETY',
];

export function numberToEnglishWord(n: number): string {
  if (n < 0) return 'ZERO';
  if (n < 20) return ONES[n];
  if (n < 100) {
    const ten = Math.floor(n / 10);
    const rem = n % 10;
    return rem === 0 ? TENS[ten] : `${TENS[ten]} ${ONES[rem]}`;
  }
  if (n < 1000) {
    const hundred = Math.floor(n / 100);
    const rem = n % 100;
    return rem === 0
      ? `${ONES[hundred]} HUNDRED`
      : `${ONES[hundred]} HUNDRED ${numberToEnglishWord(rem)}`;
  }
  return 'ONE THOUSAND';
}

export function countLetters(input: string): number {
  const lettersOnly = input.replace(/[^a-zA-Z]/g, '');
  return lettersOnly.length;
}

export function computeBlackHoleChain(rawInput: string): BlackHoleStep[] {
  const cleaned = rawInput.trim().toUpperCase();
  if (!cleaned) return [];

  const initialCount = countLetters(cleaned);
  if (initialCount === 0) return [];

  const steps: BlackHoleStep[] = [];
  let currentWord = cleaned;
  let currentCount = initialCount;

  steps.push({
    word: currentWord,
    letterCount: currentCount,
    isBlackHole: false,
  });

  let guard = 0;
  while (guard < 12) {
    guard++;
    const nextWord = numberToEnglishWord(currentCount);
    const nextCount = countLetters(nextWord);
    const isBlackHole = nextWord === 'FOUR' && nextCount === 4;

    steps.push({
      word: nextWord,
      letterCount: nextCount,
      isBlackHole,
    });

    if (isBlackHole) {
      break;
    }
    currentWord = nextWord;
    currentCount = nextCount;
  }

  return steps;
}
