import { t } from "@/i18n";

import packageJson from "../../package.json";
import { PRODUCT_NAME } from "./brand";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: PRODUCT_NAME,
  version: packageJson.version,
  copyright: `© ${currentYear}, ${PRODUCT_NAME}.`,
  meta: {
    title: t("{productName} | Autonomous Penetration Testing Console", { productName: PRODUCT_NAME }),
    description: t("Console for the LLM-driven autonomous penetration testing system"),
  },
};
