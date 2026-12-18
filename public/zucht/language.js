export const ru = (() => {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem("imker-zucht:language") === "ru"
    );
  } catch {
    return false;
  }
})();
export function switchLanguage() {
  localStorage.setItem("imker-zucht:language", ru ? "de" : "ru");
  location.reload();
}

const pluralRules = new Intl.PluralRules("ru");
export function noun(n, one, few, many) {
  const form = pluralRules.select(n);
  return form === "one" ? one : form === "few" ? few : many;
}
