export function replaceTemplate(
  template: string,
  values: Record<string, string>
) {
  return Object.entries(values).reduce(
    (acc, [key, value]) => acc.replace(`{${key}}`, value),
    template
  );
}