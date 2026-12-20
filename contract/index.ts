// The contract of a component. This folder is the only source of the rules:
// the CLI, the gallery and llms.txt all read from here.
export { CONTRACT_VERSION } from "./version.ts";
export { CATEGORIES, type Category } from "./categories.ts";
export { GESTURES, type Gesture } from "./gestures.ts";
export { TYPES, TAG_PATTERN, type ComponentType } from "./kinds.ts";
export { ALLOWED_IMPORTS, isAllowedImport, packageOf, packagesToInstall } from "./allowlist.ts";
export { ERRORS, type ErrorCode } from "./errors.ts";
export { REF_PATTERN, LIMITS, TEMPLATE, GROUNDS, fillCaption, type Ground } from "./meta.ts";
export { DEMO_STEPS, type DemoStep } from "./demo.ts";
export { FORBIDDEN_GLOBALS, FORBIDDEN_MEMBERS, FORBIDDEN_PROPS, GUARDED_OBJECTS } from "./forbidden.ts";
export { CAPTION_BLACKLIST } from "./blacklist.ts";
export { ROOT_FILES, ROOT_DIRS, ASSET_EXTENSIONS, ASSET_FOLDER_BYTES } from "./root.ts";
export { COMPONENT_EXT, COMPONENT_INDEX } from "./files.ts";
export { publicSource } from "./source.ts";
export { ASSET_IMPORT, assetUrl, linkAssets, linkedAssets } from "./assets.ts";
export { GALLERY_URL, SITE_PAGES, componentUrl, registryUrl } from "./site.ts";
export { integrationPrompt, paramType, paramValue, pascal, type Param, type PromptInput } from "./prompt.ts";
