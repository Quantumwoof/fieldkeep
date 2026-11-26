import "./styles.css";
import { mount } from "./app";

const root = document.getElementById("app");
if (!root) {
  throw new Error("FieldKeep root element #app was not found.");
}

void mount(root);

if (import.meta.env.PROD) {
  void import("virtual:pwa-register")
    .then(({ registerSW }) => {
      registerSW({ immediate: true });
    })
    .catch(() => {
      // Service worker is optional in preview environments that don't inject the virtual module.
    });
}
