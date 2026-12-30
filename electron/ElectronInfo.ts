/**
 * Renderer-visible metadata about the hosting Electron runtime.
 */
/** Electron platform/version information exposed to the renderer. */
export interface ElectronInfo {
  /** Host operating system platform. */
  readonly platform: NodeJS.Platform;
  /** Electron runtime version string. */
  readonly electronVersion: string;
}
