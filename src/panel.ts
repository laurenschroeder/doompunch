import {
  createSystem,
  PanelUI,
  PanelDocument,
  eq,
  VisibilityState,
  UIKitDocument,
  UIKit,
} from "@iwsdk/core";

export class PanelSystem extends createSystem({
  welcomePanel: {
    required: [PanelUI, PanelDocument],
    where: [eq(PanelUI, "config", "/./ui/welcome.json")],
  },
}) {
  private statusText?: any;
  private xrButton?: any;
  private panelReady = false;

  showMessage(text: string) {
    if (!this.panelReady) {
      console.warn("[PanelSystem] Panel not ready yet!");
      return;
    }

    if (this.statusText) {
      console.log("[PanelSystem] Updating statusText.children to:", [text]);
      this.statusText.textContent = text;
      console.log("[PanelSystem] After update, children are:", this.statusText.children);
    }
  }

  init() {
    console.log("[PanelSystem] init() called");
    this.queries.welcomePanel.subscribe("qualify", (entity) => {
      console.log('config', entity.getValue(PanelUI, "config"));

      console.log("[PanelSystem] welcomePanel entity qualified!");
      const document = PanelDocument.data.document[entity.index] as UIKitDocument;

      console.log("[PanelSystem] document:", document);

      if (!document) {
        console.warn("[PanelSystem] document is null/undefined!");
        return;
      }

      // Get both elements
      this.statusText = document.getElementById("statusText");
      this.xrButton = document.getElementById("xr-button");

      console.log("[PanelSystem] getElementById statusText:", this.statusText);
      console.log("[PanelSystem] getElementById xr-button:", this.xrButton);

      // Mark panel as ready
      this.panelReady = true;
      console.log("[PanelSystem] panelReady = true");

      if (this.statusText) {
        console.log("[PanelSystem] Calling showMessage...");
        this.showMessage("Panel loaded!");
      } else {
        console.warn("[PanelSystem] statusText element not found in document!");
      }

      if (this.xrButton) {
        console.log("[PanelSystem] xr-button found, adding click listener");
        this.xrButton.addEventListener("click", () => {
          const panelEntity = this.queries.welcomePanel.entities.values().next().value;
          if (panelEntity) {
            //  this.xrButton.classList.add("hidden");
            console.log("[PanelSystem] Panel hidden");
          }
          console.log("[PanelSystem] xr-button clicked");
          if (this.world.visibilityState.value === VisibilityState.NonImmersive) {
            this.world.launchXR();
          } else {
            this.world.exitXR();
          }
        });
      }

      // Update button text on visibility change
      this.world.visibilityState.subscribe((visibilityState) => {
        console.log("[PanelSystem] visibilityState changed to:", visibilityState);
        if (this.xrButton) {
          if (visibilityState === VisibilityState.NonImmersive) {
            this.xrButton.textContent = "Enter XR";
          } else {
            this.xrButton.textContent = "Exit to Browser";
          }
        }
      });
    });
  }
}