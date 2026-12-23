/** Stands in for the decoders of packed models, which this app never loads (vite.config.ts). */
const none = function (): never {
  throw new Error('This app has no packed models.');
};
export { none as DRACOLoader, none as KTX2Loader };
