import { getTranslations } from "next-intl/server";
import type { FactLabels } from "@/components/otto/weighing-facts";
import type { Locale } from "./locales";

/** Words for touch, stones and silver in one locale (the "touch" namespace). Drafts until checked by the trade. */
export async function touchWords(locale: Locale) {
  const t = await getTranslations({ locale, namespace: "touch" });
  const labels: FactLabels = {
    touch: (value) => t("touchValue", { value }),
    fromLot: t("fromLot"),
    gross: t("gross"),
    stones: t("stones"),
    stonesCount: (count) => t("stonesCount", { count }),
    net: t("net"),
    carats: (value) => t("carats", { value }),
    seeSlip: t("seeSlip"),
  };
  return { t, labels };
}
