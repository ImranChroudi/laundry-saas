/** Fill `{key}` placeholders in a translated template. */
export function replacePlaceholders(
  template: string,
  values: Record<string, string>
) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}
