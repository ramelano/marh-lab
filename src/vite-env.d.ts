/// <reference types="vite/client" />

declare module "*.css";

/** Build stamp injected by vite.config.ts (same value as dist/version.json). */
declare const __BUILD_ID__: string;
