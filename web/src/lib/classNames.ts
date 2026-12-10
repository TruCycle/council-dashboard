// Copied from TruCycle/web-frontend at commit bcd48af: src/shared/utils/classNames.ts
type ClassToken = string | false | null | undefined

export function classNames(...tokens: ClassToken[]): string {
  return tokens.filter((token): token is string => Boolean(token)).join(' ')
}
