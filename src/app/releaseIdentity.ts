export type ReleaseIdentity = {
  readonly tag: string;
  readonly commit: string;
};

declare const __APP_RELEASE_TAG__: string | undefined;
declare const __APP_RELEASE_COMMIT__: string | undefined;

declare global {
  interface Window {
    __APP_RELEASE_IDENTITY__?: ReleaseIdentity;
  }
}

export const APP_RELEASE_IDENTITY: ReleaseIdentity = Object.freeze({
  tag: typeof __APP_RELEASE_TAG__ === "string" ? __APP_RELEASE_TAG__ : "dev",
  commit: typeof __APP_RELEASE_COMMIT__ === "string" ? __APP_RELEASE_COMMIT__ : "local",
});
