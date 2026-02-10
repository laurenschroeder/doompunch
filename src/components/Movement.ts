import { createComponent, Types } from "@iwsdk/core";

export const Movement = createComponent("Movement", {
    speed: { type: Types.Float32, default: 0 },
});