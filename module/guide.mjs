/** La guía dentro de Foundry, que sirve los .html como texto: se lee el archivo y se muestra desde la memoria. */
import { ID } from "./config.mjs";
import { Panel } from "./app.mjs";
import { setting } from "./ui.mjs";
import { t } from "./i18n.mjs";
let url = "";
export class GuideApp extends Panel {
  static DEFAULT_OPTIONS = { id: "fg-guide", classes: ["fg-guide"], window: { title: "frostgrave.UI.GuiaDelSistema", icon: "fa-solid fa-book-open" }, position: { width: 1100, height: 820 } };
  async _renderHTML() {
    if (!url) {
      const base = `${new URL(foundry.utils.getRoute(`systems/${ID}/wiki`), location.href).href}/`, text = await (await fetch(`${base}index.html`)).text();
      url = URL.createObjectURL(new Blob([text.replace("<head>", `<head><base href="${base}">`)], { type: "text/html" }));
    }
    return `<iframe src="${url}#${setting("game")}" title="${t("frostgrave.UI.GuiaDelSistema")}"></iframe>`;
  }
}
