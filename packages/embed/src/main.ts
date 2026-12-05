import { start } from "./boot";

// document.currentScript is only set while this script is first running.
start(document.currentScript).catch(() => {});
