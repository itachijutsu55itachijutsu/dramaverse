export type Rules = {
  publication: string;
  processing: string;
  releaseAt: Date;
  expiresAt?: Date | null;
  countries: string[];
  access: string;
  duration: number;
};
export function authorize(rules: Rules, now: Date, country?: string) {
  if (
    rules.publication !== "published" ||
    rules.processing !== "ready" ||
    !(rules.releaseAt <= now) ||
    (rules.expiresAt && !(rules.expiresAt > now))
  )
    return "unavailable";
  if (
    rules.countries.length &&
    (!country || !rules.countries.includes(country))
  )
    return "restricted";
  if (rules.access !== "free") return "locked";
  if (!Number.isFinite(rules.duration) || rules.duration <= 0)
    return "unavailable";
  return "allowed";
}
export function tokenExpiry(rules: Rules, now: Date) {
  return Math.floor(
    Math.min(
      now.getTime() + (Math.ceil(rules.duration) + 180) * 1000,
      rules.expiresAt?.getTime() ?? Infinity,
    ) / 1000,
  );
}
