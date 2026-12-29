import welcomeHints from '../config/welcomeHints.json'

export function pickWelcomeHint(random: () => number = Math.random): string {
  return welcomeHints[Math.floor(random() * welcomeHints.length)]
}
