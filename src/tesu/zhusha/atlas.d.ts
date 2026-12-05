// Build-time lossless Zhusha sprite atlases (zhusha/atlas-plugin.ts); null on the dev server.
declare module "virtual:tesu-zhusha-atlas" {
  const atlas: import("./atlas-types.ts").ZhushaAtlasBundle | null;
  export default atlas;
}
