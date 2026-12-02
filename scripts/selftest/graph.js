// The local graph and the graph view actually draw, and frontmatter shows as Properties.
s().openNote("Second Brain.md");
await until(() => painted(".local-graph canvas") > 1000, 6000);
check("local graph draws", painted(".local-graph canvas") > 1000, painted(".local-graph canvas"));
document.activeElement?.blur();
check("frontmatter shows as Properties", await until(() => document.querySelector(".cm-properties"), 2000));
s().toggleGraph();
await until(() => painted(".graph-view canvas") > 1000, 6000);
check("graph view draws", painted(".graph-view canvas") > 1000, painted(".graph-view canvas"));
s().toggleGraph(); await wait(200);
// A note with no links: the local graph shows one small dot, not a canvas filled with it.
const lone = await tempNote("Selftest Lone Note", "No links here.\n");
s().openNote(lone);
await until(() => painted(".local-graph canvas") > 0, 6000); await wait(800); // let the zoom settle
const c = document.querySelector(".local-graph canvas");
const share = painted(".local-graph canvas") / (c.width * c.height);
check("a note without links shows a small dot, not a filled graph", share > 0 && share < 0.1, Math.round(share * 1000) / 10 + "% painted");
await purge(lone);
return report();
