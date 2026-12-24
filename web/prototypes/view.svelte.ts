/** What the prototype is showing. It lives in the address, so a view can be shared. */
const CHOICES = {
  page: ["path", "stop", "arrival", "ranks"],
  day: ["first", "twentieth", "challenge", "finished"],
  theme: ["auto", "light", "dark"],
} as const;

type View = { -readonly [Name in keyof typeof CHOICES]: (typeof CHOICES)[Name][number] };

function fromAddress(): View {
  const asked = new URLSearchParams(location.hash.slice(1));
  const choose = <Name extends keyof View>(name: Name, fallback: View[Name]): View[Name] =>
    CHOICES[name].find((choice): choice is View[Name] => choice === asked.get(name)) ?? fallback;
  return {
    page: choose("page", "path"),
    day: choose("day", "twentieth"),
    theme: choose("theme", "auto"),
  };
}

export const view = $state(fromAddress());

export function toAddress(): string {
  return `#${new URLSearchParams({ ...view })}`;
}

export function readAddress(): void {
  Object.assign(view, fromAddress());
}
