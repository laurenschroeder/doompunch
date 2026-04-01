import { createComponent, Types } from "@iwsdk/core";

export const AnimationClip = createComponent("AnimationClip", {
    key: { type: Types.String, default: '' },
    gltfkey: { type: Types.String, default: '' },
    position: { type: Types.Vec3, default: [0, 0, 0] },

});