import type { Language } from "../hooks/use-language";

export function ProviderAddress({ language }: { language: Language }) {
  return (
    <address>
      Gregor Zapko<br />
      Bövinghauser Hellweg 10<br />
      44805 Bochum<br />
      {language === "de" ? "Deutschland" : "Германия"}<br />
      <a href="mailto:imkerlogbuch@gmail.com">imkerlogbuch@gmail.com</a>
    </address>
  );
}
